import mongoose, { Schema } from 'mongoose';
// Base interface for data operations (insert, update)
export interface SnapshotData {
	roomId: string;
	snapshotId: string;
	compressedSnapshotData: string;
	snapshotTotalEventCount: number;
}

const SnapshotSchema = new Schema(
	{
		snapshotId: { type: String, required: true, unique: true },
		roomId: { type: String, required: true },
		compressedSnapshotData: { type: String, required: true },
		snapshotTotalEventCount: { type: Number, required: true },
	},
	{ timestamps: true },
);

export default mongoose.model<SnapshotData>('SnapshotSchema', SnapshotSchema);
