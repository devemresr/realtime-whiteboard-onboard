const writeOverMetaDataScript = `
local roomMetaDataHashKey = KEYS[1]
local snapshotPendingActiveRoomsKey = KEYS[2]
local persistencePendingActiveRoomsKey = KEYS[3]
local roomId = ARGV[1]
local roomMetaDataJson = ARGV[2]
local roomMetaDataFromDb = cjson.decode(roomMetaDataJson)

redis.call('HSET', roomMetaDataHashKey,
    'inflightAwaitingProcessingCount', tostring(roomMetaDataFromDb.inflightAwaitingProcessingCount),
    'persistedAwaitingSnapshotCount', tostring(roomMetaDataFromDb.persistedAwaitingSnapshotCount),
    'snapshottedAwaitingPersistCount', tostring(roomMetaDataFromDb.snapshottedAwaitingPersistCount),
    'completedProcessingCount', tostring(roomMetaDataFromDb.completedProcessingCount),
    'snapshotCount', tostring(roomMetaDataFromDb.snapshotCount),
    'snapshotTotalEventCount', tostring(roomMetaDataFromDb.snapshotTotalEventCount),
    'lastSnapshotAt', tostring(roomMetaDataFromDb.lastSnapshotAt),
    'lastPersistedAt', tostring(roomMetaDataFromDb.lastPersistedAt),
    )


-- Add to active rooms
redis.call('SADD', persistencePendingActiveRoomsKey, roomId)
redis.call('EXPIRE', persistencePendingActiveRoomsKey, 3600)
redis.call('SADD', snapshotPendingActiveRoomsKey, roomId)
redis.call('EXPIRE', snapshotPendingActiveRoomsKey, 3600)

-- Set TTL on metadata
redis.call('EXPIRE', roomMetaDataHashKey, 3600)

return 1
`;

export default writeOverMetaDataScript;
