import { Schema, model } from 'mongoose';
import { MessageCategory, CanvasOperationType } from '@/types';

// Base Point Schema (subdocument)
const BasePointSchema = new Schema(
	{
		x: { type: Number },
		y: { type: Number },
		timestamp: { type: Number },
	},
	{ _id: false },
); // Don't create _id for subdocuments

// Drawing Point Schema
const DrawingPointSchema = new Schema(
	{
		x: { type: Number },
		y: { type: Number },
		brushSize: { type: Number, min: 0 },
		brushColor: { type: String, match: /^#[0-9A-F]{6}$/i },
	},
	{ _id: false },
);

// Eraser Point Schema
const EraserPointSchema = new Schema(
	{
		x: { type: Number },
		y: { type: Number },
		brushSize: { type: Number, min: 0 },
	},
	{ _id: false },
);

// Base canvasOperation Schema
const BaseCanvasOperation = new Schema(
	{
		roomId: { type: String, required: true, index: true },
		category: {
			type: String,
			required: true,
			enum: Object.values(MessageCategory),
		},
		strokeId: { type: String, required: true, index: true },
		canvasMessageId: { type: String, required: true, unique: true },
		authorId: { type: String, required: true, index: true },
		packetSequenceNumber: { type: Number, required: true, min: 0 },
		strokeSequenceNumber: { type: Number, required: true, min: 0 },
		isLastPacket: { type: Boolean, default: false },
		timestamp: { type: Number, default: Date.now },
	},
	{
		discriminatorKey: 'type',
		collection: 'canvasOperations', // All canvasOperation in same collection with discriminators
	},
);

// Indexes for efficient querying
// Compound indexes only — defined after schema, before model()
BaseCanvasOperation.index({ roomId: 1, strokeId: 1 });
BaseCanvasOperation.index({ strokeId: 1, packetSequenceNumber: 1 });

// Create the base model
export const CanvasOperation = model('CanvasOperation', BaseCanvasOperation);

// Drawing CanvasOperation Discriminator
export const DrawingOperationModel = CanvasOperation.discriminator(
	CanvasOperationType.DRAWING,
	new Schema({
		points: {
			type: [DrawingPointSchema],
		},
	}),
);

// Eraser CanvasOperation Discriminator
export const EraserOperationModel = CanvasOperation.discriminator(
	CanvasOperationType.ERASER,
	new Schema({
		points: {
			type: [EraserPointSchema],
		},
	}),
);

// Lasso CanvasOperation Discriminator
export const LassoOperationModel = CanvasOperation.discriminator(
	CanvasOperationType.LASSO,
	new Schema({
		points: { type: [BasePointSchema] },
	}),
);
