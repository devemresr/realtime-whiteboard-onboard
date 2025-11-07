import mongoose, { Schema, Document, HydratedDocument } from 'mongoose';

interface Stroke {
	x: number;
	y: number;
	timestamp: number;
}

// Base interface for data operations (insert, update)
export interface RoomDataBase {
	roomId: string;
	strokes: Stroke[];
	strokeId: string;
	packageSequenceNumber: number;
	isLastPackage?: boolean;
	strokeSequenceNumber: number;
	packageId: string;
	redisMessageId: string;
}

// Document interface that extends both base and Document
export interface RoomData extends RoomDataBase, Document {}

const StrokeSchema = new Schema<Stroke>(
	{
		// todo make it required later
		x: { type: Number, required: false },
		y: { type: Number, required: false },
		timestamp: { type: Number, required: false },
	},
	{ _id: false } // no separate id for subdocs
);

const RoomDataSchema = new Schema<RoomData>(
	{
		roomId: { type: String, required: true },
		// todo make it required later
		strokes: { type: [StrokeSchema], required: false },
		strokeId: { type: String, required: true },
		packageSequenceNumber: { type: Number, required: true },
		isLastPackage: { type: Boolean, required: false },
		strokeSequenceNumber: { type: Number, required: true },
		packageId: { type: String, required: true },
		redisMessageId: { type: String, required: false },
	},
	{ timestamps: true }
);

RoomDataSchema.virtual('clean').get(function (
	this: HydratedDocument<RoomData>
) {
	const obj = this.toObject();
	delete obj._id;
	delete (obj as any).createdAt; // Type assertion since timestamps aren't in base type
	delete (obj as any).updatedAt;
	return obj;
});

export default mongoose.model<RoomData>('RoomData', RoomDataSchema);
