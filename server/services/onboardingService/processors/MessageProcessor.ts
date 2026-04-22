import {
	MessageCategory,
	NetworkCanvasMessage,
	NetworkCanvasOperation,
	NetworkCanvasEvent,
} from '@/types';

export class MessageProcessor {
	groupByCategory(messages: NetworkCanvasMessage[]): {
		[MessageCategory.DRAWING]?: NetworkCanvasOperation[];
		[MessageCategory.EVENT]?: NetworkCanvasEvent[];
	} {
		return messages.flat().reduce(
			(acc, msg) => {
				const category = msg.category;
				if (!acc[category]) acc[category] = [];
				(acc[category] as NetworkCanvasMessage[]).push(msg);
				return acc;
			},
			{} as {
				[MessageCategory.DRAWING]?: NetworkCanvasOperation[];
				[MessageCategory.EVENT]?: NetworkCanvasEvent[];
			},
		);
	}

	groupAndSortByPacketSequenceOrder(
		packets: NetworkCanvasOperation[],
	): NetworkCanvasOperation[][] {
		const grouped = packets.flat().reduce(
			(acc, packet) => {
				const { strokeId } = packet;
				if (!acc[strokeId]) acc[strokeId] = [];
				acc[strokeId].push(packet);
				return acc;
			},
			{} as Record<string, NetworkCanvasOperation[]>,
		);

		return Object.values(grouped).map((group) =>
			group.length === 1
				? group
				: group.sort((a, b) => a.packetSequenceNumber - b.packetSequenceNumber),
		);
	}
}
