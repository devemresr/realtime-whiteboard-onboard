import { gunzip as gUnzipCallback } from 'zlib';
import { promisify } from 'util';
import SnapshotSchema, { SnapshotData } from '../../../schemas/SnapshotSchema';
import { REDIS_KEYS } from '../../../constants/RedisConstants';
import { CacheMiss } from '../onboardingTypes';
import { cleanDocument } from '../../../util/cleanDocuments';

const gunzip = promisify(gUnzipCallback);

export class SnapshotLoader {
	async load(
		roomId: string,
		cachedSnapshots: any[],
		snapshotEventCount: number,
		cacheMisses: CacheMiss[]
	): Promise<{ messages: any[]; packageIds: string[] }> {
		// Case 1: No snapshots expected
		if (snapshotEventCount === 0) {
			return { messages: [], packageIds: [] };
		}

		// Case 2: Snapshots expected but cache is empty - load from DB
		if (snapshotEventCount > 0 && cachedSnapshots.length === 0) {
			return await this.loadFromDb(roomId, cacheMisses);
		}

		// Case 3: Use cached snapshots
		return await this.loadFromCache(cachedSnapshots);
	}

	private async loadFromDb(
		roomId: string,
		cacheMisses: CacheMiss[]
	): Promise<{ messages: any[]; packageIds: string[] }> {
		const snapshotsFromDb = await SnapshotSchema.find({ roomId }).lean();
		const unzippedSnapshots = await this.unzip(snapshotsFromDb);

		const messages = unzippedSnapshots.flatMap(({ data }) => data);
		const packageIds = this.extractPackageIds(unzippedSnapshots);

		cacheMisses.push({
			key: REDIS_KEYS.roomData.cachedSnapshots(roomId),
			data: snapshotsFromDb.map(cleanDocument),
		});

		console.log(
			`[ONBOARDING] Loaded ${messages.length} events from DB snapshots`
		);
		return { messages, packageIds };
	}

	private async loadFromCache(
		cachedSnapshots: any[]
	): Promise<{ messages: any[]; packageIds: string[] }> {
		const unzippedSnapshots = await this.unzip(cachedSnapshots);
		const messages = unzippedSnapshots.flatMap(({ data }) => data);
		const packageIds = this.extractPackageIds(unzippedSnapshots);

		console.log(`[ONBOARDING] Loaded ${messages.length} events from cache`);
		return { messages, packageIds };
	}

	private async unzip<T>(
		snapshots: string[] | SnapshotData[]
	): Promise<Array<{ id: string; data: T }>> {
		const entries = this.parseSnapshots(snapshots);
		const unzipped: Array<{ id: string; data: T }> = [];

		for (const entry of entries) {
			try {
				const compressedBuffer = Buffer.from(entry.compressed, 'base64');
				const decompressed = await gunzip(compressedBuffer);
				const data = JSON.parse(decompressed.toString());

				unzipped.push({ id: entry.id, data });
			} catch (error) {
				console.error(
					`[ONBOARDING] Failed to decompress snapshot ${entry.id}:`,
					error
				);
			}
		}

		return unzipped;
	}

	private parseSnapshots(
		snapshots: string[] | SnapshotData[]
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

	private extractPackageIds(snapshots: any[]): string[] {
		return snapshots.flatMap((snapshot) =>
			snapshot.data.map((item: any) => item.packageId)
		);
	}
}
