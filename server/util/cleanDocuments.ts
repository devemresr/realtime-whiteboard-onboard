export function cleanDocument<T extends Record<string, any>>(
	doc: T,
): Omit<T, '_id' | 'createdAt' | 'updatedAt' | '__v'> {
	const result = { ...doc };
	delete result._id;
	delete result.createdAt;
	delete result.updatedAt;
	delete result.__v;
	return result;
}
