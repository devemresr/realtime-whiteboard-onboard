import { cleanDocument } from '../../../util/cleanDocuments';
import { CanvasOperation as CanvasOperationModule } from '../../../schemas/CanvasOperations';
import { Event } from '../../../schemas/CanvasEvents';
import { REDIS_KEYS } from '../../../constants/RedisConstants';
import logger from '../../../util/logger';
import { CanvasEvent, CanvasOperation } from '@/types';
import { CacheMiss } from '../onboardingTypes';
import { log } from 'node:console';

interface CanvasDataLoaderResults {
	canvasPackets: CanvasOperation[];
	canvasEvents: CanvasEvent[];
	cacheMisses: CacheMiss[];
}

// Responsible for pulling canvas packets and events from the DB,
// either in full or filtered to exclude already-snapshotted packages.
export class CanvasDataLoader {
	async load(
		roomId: string,
		excludePackageIds: string[],
		loadAll: boolean,
	): Promise<CanvasDataLoaderResults> {
		if (loadAll) {
			return this.loadAll(roomId);
		}

		if (excludePackageIds.length > 0) {
			return this.loadExcluding(roomId, excludePackageIds);
		}

		// Nothing to load — caller already has everything it needs
		return { canvasPackets: [], canvasEvents: [], cacheMisses: [] };
	}

	// Fetches the entire canvas history for a room, no filters applied
	private async loadAll(roomId: string): Promise<CanvasDataLoaderResults> {
		const [rawPackets, rawEvents] = await Promise.all([
			CanvasOperationModule.find({ roomId }).lean(),
			Event.find({ roomId }).lean(),
		]);
		const log = logger.child({ method: 'loadAll' });
		log.debug({ rawPackets }, 'loaded all operations');

		const canvasPackets = rawPackets.map(
			cleanDocument,
		) as unknown as CanvasOperation[];
		const canvasEvents = rawEvents.map(
			cleanDocument,
		) as unknown as CanvasEvent[];

		logger.debug(
			{
				roomId,
				canvasPacketsCount: canvasPackets.length,
				canvasEventsCount: canvasEvents.length,
			},
			'Loaded full canvas history from DB',
		);

		return {
			canvasPackets,
			canvasEvents,
			cacheMisses: [
				{
					key: REDIS_KEYS.roomData.persistedAwaitingSnapshot(roomId),
					data: [...canvasPackets, ...canvasEvents],
				},
			],
		};
	}

	// Fetches only the packages the caller doesn't already have (i.e. not yet snapshotted)
	private async loadExcluding(
		roomId: string,
		excludePackageIds: string[],
	): Promise<CanvasDataLoaderResults> {
		const [rawPackets, rawEvents] = await Promise.all([
			CanvasOperationModule.find({
				roomId,
				packageId: { $nin: excludePackageIds },
			}).lean(),
			Event.find({ roomId, packageId: { $nin: excludePackageIds } }).lean(),
		]);

		const canvasPackets = rawPackets.map(
			cleanDocument,
		) as unknown as CanvasOperation[];
		const canvasEvents = rawEvents.map(
			cleanDocument,
		) as unknown as CanvasEvent[]; // tpye field of the canvasEvent will exist at runtime ts needs assertion

		logger.debug(
			{
				roomId,
				missingPacketsCount: canvasPackets.length,
				missingEventsCount: canvasEvents.length,
				excludedCount: excludePackageIds.length,
			},
			'Loaded missing canvas data, excluding snapshotted packages',
		);

		return {
			canvasPackets,
			canvasEvents,
			cacheMisses: [
				{
					key: REDIS_KEYS.roomData.persistedAwaitingSnapshot(roomId),
					data: [...canvasPackets, ...canvasEvents],
				},
			],
		};
	}
}
