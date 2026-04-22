import { Schema, model } from 'mongoose';
import { CanvasMessageType, EventType, CanvasOperationType } from '@/types';
import { Model } from 'mongoose';
import {
	DrawingOperationModel,
	EraserOperationModel,
	LassoOperationModel,
} from './CanvasOperations';

// Base event schema — all events share these fields
const BaseEventSchema = new Schema(
	{
		canvasMessageId: { type: String, required: true, index: true },
		roomId: { type: String, required: true, index: true },
		authorId: { type: String, required: true, index: true },
		category: { type: String, required: true },
		timestamp: { type: Number, default: Date.now },
	},
	{
		discriminatorKey: 'type',
		timestamps: true,
		collection: 'events',
	},
);

// Compound indexes only — defined after schema, before model()
BaseEventSchema.index({ roomId: 1, authorId: 1 });
BaseEventSchema.index({ roomId: 1, timestamp: -1 }); // chronological room queries

export const Event = model('Event', BaseEventSchema);

// Erase event — has meaningful data worth keeping
export const EraseEventModel = Event.discriminator(
	EventType.ERASE,
	new Schema({
		erasedStrokeIds: { type: [String], required: true },
	}),
);

// Presence events — no extra fields for now, schema can expand later
export const UserJoinEventModel = Event.discriminator(
	EventType.USER_JOIN,
	new Schema({}),
);

export const UserLeaveEventModel = Event.discriminator(
	EventType.USER_LEAVE,
	new Schema({}),
);

export const modelMap: Record<CanvasMessageType, Model<any>> = {
	// Operations
	[CanvasOperationType.DRAWING]: DrawingOperationModel,
	[CanvasOperationType.ERASER]: EraserOperationModel,
	[CanvasOperationType.LASSO]: LassoOperationModel,
	// Events
	[EventType.ERASE]: EraseEventModel,
	[EventType.USER_JOIN]: UserJoinEventModel,
	[EventType.USER_LEAVE]: UserLeaveEventModel,
};
