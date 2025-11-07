import Redis from 'ioredis';
import { getOnboardingData } from '../../scripts/getOnboardingData';
import { REDIS_KEYS } from '../../constants/RedisConstants';
import { OnboardingDataTuple, CacheMiss } from './onboardingTypes';
import { DebugLogger } from './onboardingDebugLogger';
import { SnapshotLoader } from './loaders /SnapshotLoader';
import { StrokeLoader } from './loaders /StrokeLoader';
import { MetadataLoader } from './loaders /MetadataLoader';
import { CacheManager } from './managers/CacheManager';
import { MessageProcessor } from './processors/MessageProcessor';

export class OnboardingService {
	private redis: Redis;
	private debugLogger: DebugLogger;
	private snapshotLoader: SnapshotLoader;
	private strokeLoader: StrokeLoader;
	private metadataLoader: MetadataLoader;
	private cacheManager: CacheManager;
	private messageProcessor: MessageProcessor;

	constructor(redis: Redis) {
		this.redis = redis;
		this.debugLogger = new DebugLogger();
		this.snapshotLoader = new SnapshotLoader();
		this.strokeLoader = new StrokeLoader();
		this.metadataLoader = new MetadataLoader(redis);
		this.cacheManager = new CacheManager(redis);
		this.messageProcessor = new MessageProcessor();
	}

	// async getData(roomId: string) { currently hardcoded roomId for dev purposes
	async getData() {
		const roomId = 'room2';
		const cacheMisses: CacheMiss[] = [];
		const res = await this.fetchOnboardingData(roomId);

		// Handle missing metadata
		if (res[0] === 0) {
			const metadata = await this.metadataLoader.loadFromDb(roomId);
			if (metadata) {
				return await this.getData();
			}
			throw new Error(`Failed to initialize metadata for room: ${roomId}`);
		}

		const [
			metaDataExists,
			cachedSnapshots,
			persistedAwaitingSnapshotEvents,
			inflightAwaitingProcessingEvents,
			debugArray,
		] = res;

		const debug = this.debugLogger.log(res);

		const allMessages = await this.loadAllRoomMessages(
			roomId,
			debug,
			cachedSnapshots,
			inflightAwaitingProcessingEvents,
			persistedAwaitingSnapshotEvents,
			cacheMisses
		);

		await this.cacheManager.writeMisses(cacheMisses);

		return this.messageProcessor.groupAndSortByStroke(allMessages);
	}

	private async fetchOnboardingData(
		roomId: string
	): Promise<OnboardingDataTuple> {
		return (await this.redis.eval(
			getOnboardingData,
			4,
			REDIS_KEYS.roomData.cachedSnapshots(roomId),
			REDIS_KEYS.roomData.roomMetaData(roomId),
			REDIS_KEYS.roomData.inflightAwaitingProcessing(roomId),
			REDIS_KEYS.roomData.persistedAwaitingSnapshot(roomId)
		)) as OnboardingDataTuple;
	}

	private async loadAllRoomMessages(
		roomId: string,
		debug: any,
		cachedSnapshots: any[],
		inflightAwaitingProcessingEvents: any,
		persistedAwaitingSnapshotEvents: any,
		cacheMisses: CacheMiss[]
	): Promise<any[]> {
		const allMessages: any[] = [];
		let remainingEvents = debug.totalEventCount;
		console.log('debug', debug);

		const { messages: snapshotMessages, packageIds } =
			await this.snapshotLoader.load(
				roomId,
				cachedSnapshots,
				debug.snapshotEventCount,
				cacheMisses
			);

		allMessages.push(...snapshotMessages);
		remainingEvents -= snapshotMessages.length;

		if (remainingEvents > 0) {
			const additionalStrokes = await this.strokeLoader.load(
				roomId,
				packageIds,
				cachedSnapshots.length === 0,
				cacheMisses
			);
			allMessages.push(...additionalStrokes);
		}

		allMessages.push(
			...this.messageProcessor.parseRedisFields(
				inflightAwaitingProcessingEvents
			),
			...this.messageProcessor.parseRedisFields(persistedAwaitingSnapshotEvents)
		);

		return allMessages;
	}
}
