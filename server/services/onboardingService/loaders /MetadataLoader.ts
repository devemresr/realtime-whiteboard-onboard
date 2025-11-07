import Redis from 'ioredis';
import RoomMetaData, { RoomMetaDataBase } from '../../../schemas/RoomMetaData';
import writeOverMetaDataScript from '../../../scripts/writeOverMetaDataScript';
import { REDIS_KEYS } from '../../../constants/RedisConstants';

export class MetadataLoader {
	private redis: Redis;
	private maxRetries = 3;
	private baseRetryDelay = 1000;

	constructor(redis: Redis) {
		this.redis = redis;
	}

	async loadFromDb(roomId: string): Promise<RoomMetaDataBase | undefined> {
		for (let attempt = 0; attempt < this.maxRetries; attempt++) {
			try {
				const dbMeta = await RoomMetaData.findOne({ roomId });

				if (!dbMeta) {
					throw new Error('No metadata found in DB');
				}

				const metaData = this.extractMetadata(dbMeta);
				await this.writeToRedis(roomId, metaData);

				console.log(`[ONBOARDING] Initialized metadata for room: ${roomId}`);
				return metaData;
			} catch (error) {
				console.error(
					`[ONBOARDING] Metadata load attempt ${attempt + 1}/${this.maxRetries} failed:`,
					error
				);

				if (attempt < this.maxRetries - 1) {
					await this.delay((attempt + 1) * this.baseRetryDelay);
				} else {
					console.error(
						`[ONBOARDING] All metadata load attempts failed for: ${roomId}`
					);
					throw new Error('Loading metadata from db has failed');
				}
			}
		}
	}

	private extractMetadata(dbMeta: any): RoomMetaDataBase {
		return {
			totalEventsReceived: dbMeta.totalEventsReceived,
			inflightAwaitingProcessingCount: dbMeta.inflightAwaitingProcessingCount,
			snapshottedAwaitingPersistCount: dbMeta.snapshottedAwaitingPersistCount,
			snapshotTotalEventCount: dbMeta.snapshotTotalEventCount,
			roomId: dbMeta.roomId,
			persistedAwaitingSnapshotCount: dbMeta.persistedAwaitingSnapshotCount,
			completedCount: dbMeta.completedCount,
			snapshotCount: dbMeta.snapshotCount,
			lastSnapshotAt: dbMeta.lastSnapshotAt,
			createdAt: dbMeta.createdAt,
			lastEventAt: dbMeta.lastEventAt,
			lastPersistedAt: dbMeta.lastPersistedAt,
			version: dbMeta.version,
			lastErrorAt: 0,
			consecutiveErrors: 0,
		};
	}

	private async writeToRedis(
		roomId: string,
		metaData: RoomMetaDataBase
	): Promise<void> {
		await this.redis.eval(
			writeOverMetaDataScript,
			3,
			REDIS_KEYS.roomData.roomMetaData(roomId),
			REDIS_KEYS.activeRooms.snapshotPendingActiveRooms(),
			REDIS_KEYS.activeRooms.persistencePendingActiveRooms(),
			roomId,
			JSON.stringify(metaData)
		);
	}

	private delay(ms: number): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, ms));
	}
}
