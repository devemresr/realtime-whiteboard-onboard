import Redis from 'ioredis';
import { CacheMiss } from '../onboardingTypes';
import { REDIS_KEY_TYPES } from '../../../constants/RedisConstants';

export class CacheManager {
	private redis: Redis;

	constructor(redis: Redis) {
		this.redis = redis;
	}

	async writeMisses(cacheMisses: CacheMiss[]): Promise<void> {
		if (!cacheMisses.length) return;

		const pipeline = this.redis.pipeline();

		cacheMisses.forEach(({ key, data }) => {
			const keyType = this.getKeyType(key);
			console.log('keyType ', keyType);

			switch (keyType) {
				case REDIS_KEY_TYPES.CACHED_SNAPSHOT:
					data.forEach((s: any) =>
						pipeline.hset(key, s.snapshotId, s.compressedSnapshotData)
					);
					break;

				case REDIS_KEY_TYPES.PERSISTED_AWAITING_SNAPSHOT:
					console.log(
						'keyType is REDIS_KEY_TYPES.PERSISTED_AWAITING_SNAPSHOT:'
					);

					data.forEach((item: any) =>
						pipeline.hset(key, item.packageId || item.id, JSON.stringify(item))
					);
					break;

				default:
					console.warn(`[ONBOARDING] Unknown Redis key type: ${keyType}`);
			}
		});

		await pipeline.exec();
		console.log(
			`[ONBOARDING] Wrote ${cacheMisses.length} cache misses to Redis`
		);
	}

	private getKeyType(key: string): string {
		// "room:room2:cached:snapshot" -> "cached:snapshot"
		return key.split(':').slice(2).join(':');
	}
}
