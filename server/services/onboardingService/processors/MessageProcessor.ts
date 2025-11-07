import { parseRedisFields } from '../../../util/parseRedisFields';

export class MessageProcessor {
	parseRedisFields(redisFields: any): any[] {
		return Object.values(parseRedisFields(redisFields));
	}

	groupAndSortByStroke(messages: any[]): any[] {
		const grouped = messages.flat().reduce(
			(acc, msg) => {
				const strokeId = msg.strokeId;
				if (!acc[strokeId]) acc[strokeId] = [];
				acc[strokeId].push(msg);
				return acc;
			},
			{} as Record<string, typeof messages>
		);

		return Object.values(grouped).map((group: any) =>
			group.length === 1
				? group
				: group.sort(
						(a: any, b: any) =>
							a.packageSequenceNumber - b.packageSequenceNumber
					)
		);
	}
}
