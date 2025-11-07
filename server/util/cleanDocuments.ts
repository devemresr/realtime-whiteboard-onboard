export function cleanDocument<T extends Record<string, any>>(
	doc: T
): Omit<T, '_id' | 'createdAt' | 'updatedAt' | '__v'> {
	const { _id, createdAt, updatedAt, __v, ...rest } = doc;
	return rest;
}
