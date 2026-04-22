import mongoose, { Schema, Document } from 'mongoose';

// Base interface for data operations (insert, update)
export interface RoomMetaDataBase {
	inflightAwaitingProcessingCount: number;
	persistedAwaitingSnapshotCount: number;
	snapshottedAwaitingPersistCount: number;
	completedProcessingCount: number;
	snapshotCount: number;
	lastSnapshotAt: number;
	lastPersistedAt: number;
	version: number;
	roomId: string;
	lastErrorMessage?: string;
	snapshotTotalEventCount: number;
}

// Document interface that extends both base and Document
export interface RoomMetaData extends RoomMetaDataBase, Document {}

const RoomMetaDataSchema = new Schema<RoomMetaData>(
	{
		// Core counters
		inflightAwaitingProcessingCount: { type: Number, required: true },
		persistedAwaitingSnapshotCount: { type: Number, required: true },
		snapshottedAwaitingPersistCount: { type: Number, required: true },
		completedProcessingCount: { type: Number, required: true },

		// Snapshot tracking
		snapshotCount: { type: Number, required: true }, // number of snapshots taken
		snapshotTotalEventCount: { type: Number, required: true }, // total events in all snapshots

		// Timestamps

		lastPersistedAt: { type: Number, required: true },
		lastSnapshotAt: { type: Number, required: true },

		// Error tracking
		lastErrorMessage: { type: String, required: false },

		// Identifiers
		roomId: { type: String, required: true },
		version: { type: Number, required: true },
	},
	{ timestamps: true },
);

export default mongoose.model<RoomMetaData>('RoomMetaData', RoomMetaDataSchema);
