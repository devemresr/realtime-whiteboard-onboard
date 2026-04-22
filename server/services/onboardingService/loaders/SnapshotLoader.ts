import { gunzip as gUnzipCallback } from 'zlib';
import { promisify } from 'util';
import SnapshotSchema, { SnapshotData } from '../../../schemas/SnapshotSchema';
import { REDIS_KEYS } from '../../../constants/RedisConstants';
import { CacheMiss } from '../onboardingTypes';
import { cleanDocument } from '../../../util/cleanDocuments';
import logger from '../../../util/logger';

const gunzip = promisify(gUnzipCallback);

interface SnapshotResult {
	messages: any[];
	packageIds: string[];
}

interface SnapshotResultWithCacheMiss extends SnapshotResult {
	cacheMisses: CacheMiss[];
}

export class SnapshotLoader {
	async load(
		roomId: string,
		cachedSnapshots: any[],
		snapshotEventCount: number,
	): Promise<SnapshotResultWithCacheMiss> {
		// Case 1: No snapshots expected
		if (snapshotEventCount === 0) {
			return { messages: [], packageIds: [], cacheMisses: [] };
		}

		// Case 2: Snapshots expected but cache is empty — load from DB and backfill cache
		if (cachedSnapshots.length === 0) {
			return await this.loadFromDb(roomId);
		}

		// Case 3: Cache was warm — unzip and return, nothing to backfill
		const { messages, packageIds } = await this.loadFromCache(cachedSnapshots);
		return { messages, packageIds, cacheMisses: [] };
	}

	// Returns cacheMisses because it fetched from DB and needs to backfill Redis
	private async loadFromDb(
		roomId: string,
	): Promise<SnapshotResultWithCacheMiss> {
		const snapshotsFromDb = await SnapshotSchema.find({ roomId }).lean();
		const unzippedSnapshots = await this.unzip(snapshotsFromDb);

		const messages = unzippedSnapshots.flatMap(({ data }) => data);
		const packageIds = this.extractPackageIds(unzippedSnapshots);

		logger.debug(
			{
				roomId,
				snapshotCount: snapshotsFromDb.length,
				messageCount: messages.length,
			},
			'Loaded snapshots from DB',
		);

		return {
			messages,
			packageIds,
			cacheMisses: [
				{
					key: REDIS_KEYS.roomData.cachedSnapshots(roomId),
					data: snapshotsFromDb.map(cleanDocument),
				},
			],
		};
	}

	// No cacheMisses — cache was already warm, nothing to backfill
	private async loadFromCache(cachedSnapshots: any[]): Promise<SnapshotResult> {
		const unzippedSnapshots = await this.unzip(cachedSnapshots);
		const messages = unzippedSnapshots.flatMap(({ data }) => data);
		const packageIds = this.extractPackageIds(unzippedSnapshots);

		logger.debug(
			{ snapshotCount: cachedSnapshots.length, messageCount: messages.length },
			'Loaded snapshots from cache',
		);

		return { messages, packageIds };
	}

	private async unzip(
		snapshots: string[] | SnapshotData[],
	): Promise<Array<{ id: string; data: Array<{ packageId: string }> }>> {
		const entries = this.parseSnapshots(snapshots);
		const unzipped: Array<{ id: string; data: Array<{ packageId: string }> }> =
			[];

		for (const entry of entries) {
			try {
				const compressedBuffer = Buffer.from(entry.compressed, 'base64');
				const decompressed = await gunzip(compressedBuffer);
				const data = JSON.parse(decompressed.toString());
				unzipped.push({ id: entry.id, data });
			} catch (error) {
				logger.error(
					{ err: error, snapshotId: entry.id },
					'Failed to decompress snapshot',
				);
			}
		}

		return unzipped;
	}

	private parseSnapshots(
		snapshots: string[] | SnapshotData[],
	): Array<{ id: string; compressed: string }> {
		if (!Array.isArray(snapshots) || snapshots.length === 0) {
			return [];
		}

		if (typeof snapshots[0] === 'string') {
			const entries: Array<{ id: string; compressed: string }> = [];
			for (let i = 0; i < snapshots.length; i += 2) {
				entries.push({
					id: snapshots[i] as string,
					compressed: snapshots[i + 1] as string,
				});
			}
			return entries;
		}

		return (snapshots as SnapshotData[]).map((snapshot) => ({
			id: snapshot.snapshotId,
			compressed: snapshot.compressedSnapshotData,
		}));
	}

	private extractPackageIds(snapshots: Array<{ data: any[] }>): string[] {
		return snapshots.flatMap(({ data }) =>
			data.map((item: any) => item.packageId),
		);
	}
}
