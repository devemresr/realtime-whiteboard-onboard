import Strokes from '../../../schemas/Strokes';
import { cleanDocument } from '../../../util/cleanDocuments';
import { REDIS_KEYS } from '../../../constants/RedisConstants';
import { CacheMiss } from '../onboardingTypes';

export class StrokeLoader {
	async load(
		roomId: string,
		excludePackageIds: string[],
		loadAll: boolean,
		cacheMisses: CacheMiss[]
	): Promise<any[]> {
		if (loadAll) {
			return await this.loadAll(roomId, cacheMisses);
		}

		if (excludePackageIds.length > 0) {
			return await this.loadExcluding(roomId, excludePackageIds, cacheMisses);
		}

		return [];
	}

	private async loadAll(
		roomId: string,
		cacheMisses: CacheMiss[]
	): Promise<any[]> {
		const allStrokes = await Strokes.find({ roomId }).lean();
		const cleaned = allStrokes.map(cleanDocument);

		cacheMisses.push({
			key: REDIS_KEYS.roomData.persistedAwaitingSnapshot(roomId),
			data: cleaned,
		});

		console.log(
			`[ONBOARDING] Loaded ${allStrokes.length} total strokes from DB`
		);
		return cleaned;
	}

	private async loadExcluding(
		roomId: string,
		excludePackageIds: string[],
		cacheMisses: CacheMiss[]
	): Promise<any[]> {
		const missingStrokes = await Strokes.find({
			roomId,
			packageId: { $nin: excludePackageIds },
		}).lean();

		const cleaned = missingStrokes.map(cleanDocument);

		cacheMisses.push({
			key: REDIS_KEYS.roomData.persistedAwaitingSnapshot(roomId),
			data: cleaned,
		});

		console.log(
			`[ONBOARDING] Loaded ${missingStrokes.length} strokes not in snapshots`
		);
		return cleaned;
	}
}
