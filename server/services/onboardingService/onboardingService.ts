import Redis from 'ioredis';
import { getOnboardingData } from '../../scripts/getOnboardingData';
import { REDIS_KEYS } from '../../constants/RedisConstants';
import { OnboardingDataTuple, CacheMiss } from './onboardingTypes';
import { DebugLogger } from './onboardingDebugLogger';
import { SnapshotLoader } from './loaders/SnapshotLoader';
import { CanvasDataLoader } from './loaders/CanvasDataLoader';
import { MetadataLoader } from './loaders/MetadataLoader';
import { CacheManager } from './managers/CacheManager';
import { MessageProcessor } from './processors/MessageProcessor';
import logger from '../../util/logger';
import {
	NetworkCanvasEvent,
	NetworkCanvasOperation,
	MessageCategory,
} from '@/types';
import { parseRedisFields } from '../../util/parseRedisFields';

interface OnboardingData {
	[MessageCategory.DRAWING]: NetworkCanvasOperation[];
	[MessageCategory.EVENT]: NetworkCanvasEvent[];
}

interface RoomMessagesResult {
	messages: (NetworkCanvasOperation | NetworkCanvasEvent)[];
	cacheMisses: CacheMiss[];
}

export class OnboardingService {
	private redis: Redis;
	private debugLogger: DebugLogger;
	private snapshotLoader: SnapshotLoader;
	private canvasDataLoader: CanvasDataLoader;
	private metadataLoader: MetadataLoader;
	private cacheManager: CacheManager;
	private messageProcessor: MessageProcessor;

	constructor(redis: Redis) {
		this.redis = redis;
		this.debugLogger = new DebugLogger();
		this.snapshotLoader = new SnapshotLoader();
		this.canvasDataLoader = new CanvasDataLoader();
		this.metadataLoader = new MetadataLoader(redis);
		this.cacheManager = new CacheManager(redis);
		this.messageProcessor = new MessageProcessor();
	}

	// async getData(roomId: string) { currently hardcoded roomId for dev purposes
	async getData(): Promise<OnboardingData> {
		const roomId = 'room2';
		const log = logger.child({ roomId, method: 'getData' });
		const cacheMisses: CacheMiss[] = [];

		log.info('Fetching onboarding data');
		const res = await this.fetchOnboardingData(roomId);

		if (res[0] === 0) {
			log.warn('Metadata missing, attempting to load from DB');
			const metadata = await this.metadataLoader.loadFromDb(roomId);
			if (metadata) {
				// metadata is now seeded into Redis, so retry from the top
				log.info('Metadata loaded from DB, retrying getData');
				return await this.getData();
			}
			log.error('Failed to initialize metadata, aborting');
			throw new Error(`Failed to initialize metadata for room: ${roomId}`);
		}

		const [
			metaDataExists,
			cachedSnapshots,
			persistedAwaitingSnapshotEvents, // events that are persisted but waiting on a snapshot
			inflightAwaitingProcessingEvents, // events currently in-flight, not yet processed
			debugArray,
		] = res;

		log.info(
			{ metaDataExists, cachedSnapshotCount: cachedSnapshots.length },
			'Onboarding data fetched',
		);
		log.debug(
			{
				persistedAwaitingSnapshotEventCount:
					persistedAwaitingSnapshotEvents.length,
				inflightAwaitingProcessingEventCount:
					inflightAwaitingProcessingEvents.length,
			},
			'Pending event queue sizes',
		);

		const debug = this.debugLogger.log(res);

		log.debug({ debug }, 'Debug summary computed');

		// pull together all the messages we need to reconstruct the room state
		const { messages } = await this.loadAllRoomMessages(
			roomId,
			debug,
			cachedSnapshots,
			inflightAwaitingProcessingEvents,
			persistedAwaitingSnapshotEvents,
		);

		log.info(
			{ totalMessages: messages.length, cacheMissCount: cacheMisses.length },
			'All room messages loaded',
		);

		// write any cache misses back so they're warm next time
		await this.cacheManager.writeMisses(cacheMisses);

		if (cacheMisses.length > 0)
			log.debug({ cacheMissCount: cacheMisses.length }, 'Cache misses written');

		// events don't have strokeId/packetSequenceNumber, filter them out before grouping
		// then re-merge after so groupByCategory gets the full picture
		const grouped = this.messageProcessor.groupAndSortByPacketSequenceOrder(
			messages.filter(
				(m): m is NetworkCanvasOperation =>
					m.category === MessageCategory.DRAWING,
			),
		);

		log.info(
			{ strokeGroupCount: grouped.length },
			'Messages grouped and sorted by stroke',
		);

		// treat the empty points as empty arrays not as empty objects since thats the expectation at the requester side
		//

		const allGroupedPackets: NetworkCanvasOperation[][] = grouped.map((group) =>
			group.map((i) => {
				return {
					...i,
					...(i.points !== undefined && { points: Object.values(i.points) }),
				} as NetworkCanvasOperation;
			}),
		);

		return this.messageProcessor.groupByCategory([
			...allGroupedPackets.flat(),
			...messages.filter(
				(m): m is NetworkCanvasEvent => m.category === MessageCategory.EVENT,
			),
		]) as OnboardingData;
	}

	// runs a Lua script in Redis to atomically grab everything we need in one shot
	private async fetchOnboardingData(
		roomId: string,
	): Promise<OnboardingDataTuple> {
		const result = (await this.redis.eval(
			getOnboardingData,
			4,
			REDIS_KEYS.roomData.cachedSnapshots(roomId),
			REDIS_KEYS.roomData.roomMetaData(roomId),
			REDIS_KEYS.roomData.inflightAwaitingProcessing(roomId),
			REDIS_KEYS.roomData.persistedAwaitingSnapshot(roomId),
		)) as OnboardingDataTuple;

		return result;
	}

	private async loadAllRoomMessages(
		roomId: string,
		debug: any,
		cachedSnapshots: OnboardingDataTuple[1],
		inflightAwaitingProcessingEvents: OnboardingDataTuple[3],
		persistedAwaitingSnapshotEvents: OnboardingDataTuple[2],
	): Promise<RoomMessagesResult> {
		const log = logger.child({ roomId, method: 'loadAllRoomMessages' });
		const allMessages: (NetworkCanvasOperation | NetworkCanvasEvent)[] = [];
		const cacheMisses: CacheMiss[] = [];
		let remainingEvents = debug.totalEventCount;

		log.info(
			{ totalEventCount: debug.totalEventCount },
			'Starting to load all room messages',
		);

		// the queued events are already in memory, so subtract them from what we still need to fetch
		const inflightAwaitingProcessingEventCount = Object.keys(
			inflightAwaitingProcessingEvents,
		).length;
		const persistedAwaitingSnapshotEventCount = Object.keys(
			persistedAwaitingSnapshotEvents,
		).length;
		remainingEvents -=
			inflightAwaitingProcessingEventCount +
			persistedAwaitingSnapshotEventCount;
		log.debug(
			{
				remainingEvents,
				inflightAwaitingProcessingEventCount,
				persistedAwaitingSnapshotEventCount,
				inflightAwaitingProcessingEvents,
				persistedAwaitingSnapshotEvents,
			},
			'Remaining events after subtracting queued events',
		);

		if (remainingEvents > 0) {
			log.info(
				{ remainingEvents, cachedSnapshotCount: cachedSnapshots.length },
				'Loading snapshot messages',
			);

			const {
				messages: snapshotMessages,
				packageIds,
				cacheMisses: snapshotCacheMisses,
			} = await this.snapshotLoader.load(
				roomId,
				cachedSnapshots,
				debug.snapshotEventCount,
			);

			cacheMisses.push(...snapshotCacheMisses);

			log.debug(
				{
					snapshotMessageCount: snapshotMessages.length,
					packageIdCount: packageIds.length,
					snapshotCacheMissCount: snapshotCacheMisses.length,
				},
				'Snapshot messages loaded',
			);

			allMessages.push(...snapshotMessages);
			remainingEvents -= snapshotMessages.length;

			// if there are still events unaccounted for, fill the gap with individual strokes
			if (remainingEvents > 0) {
				log.info(
					{ remainingEvents, fromScratch: cachedSnapshots.length === 0 },
					'Loading additional stroke messages',
				);

				// fromScratch=true means there were no snapshots at all, so load everything
				const {
					canvasPackets: additionalCanvasPackets,
					canvasEvents: additionalCanvasEvents,
					cacheMisses: strokeCacheMisses,
				} = await this.canvasDataLoader.load(
					roomId,
					packageIds,
					cachedSnapshots.length === 0,
				);

				cacheMisses.push(...strokeCacheMisses);

				log.debug(
					{
						additionalCanvasEventsCount: additionalCanvasEvents.length,
						additionalCanvasPacketCount: additionalCanvasPackets.length,
						strokeCacheMissCount: strokeCacheMisses.length,
					},
					'Additional strokes loaded',
				);

				allMessages.push(...additionalCanvasPackets, ...additionalCanvasEvents);
			} else {
				log.debug('No remaining events after snapshots, skipping stroke load');
			}
		} else {
			log.info('No remaining events requiring snapshot or stroke loading');
		}

		const parsedInflight = Object.values(
			parseRedisFields(inflightAwaitingProcessingEvents),
		) as NetworkCanvasOperation[];

		const parsedPersisted = Object.values(
			parseRedisFields(persistedAwaitingSnapshotEvents),
		) as NetworkCanvasOperation[];

		log.debug(
			{
				parsedInflightCount: parsedInflight.length,
				parsedPersistedCount: parsedPersisted.length,
			},
			'Parsed queued Redis events',
		);

		// tack the queued events onto the end — order matters here for replay
		allMessages.push(...parsedInflight, ...parsedPersisted);

		log.info({ totalMessages: allMessages.length }, 'All messages assembled');

		return { messages: allMessages, cacheMisses };
	}
}
