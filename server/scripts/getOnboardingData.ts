export const getOnboardingData = `
-- Get all snapshot IDs and their data
local cachedsnapshotHashKey = KEYS[1]
local roomMetaDataHashKey = KEYS[2]
local inflightAwaitingProcessingHashKey = KEYS[3]
local persistedAwaitingSnapshotHashKey = KEYS[4]

-- Check if the metadata exists
local roomMetaDataExists = redis.call('EXISTS', roomMetaDataHashKey)

-- If it doesnt exists return failure to solve the metadata issue and for to application to trigger a retry
if roomMetaDataExists == 0 then
    return {0, {}, {}, {}, {}}
end

-- Get total event count
local persistedAwaitingSnapshotCount = tonumber(redis.call('HGET', roomMetaDataHashKey, 'persistedAwaitingSnapshotCount')) or 0
local inflightAwaitingProcessingCount = tonumber(redis.call('HGET', roomMetaDataHashKey, 'inflightAwaitingProcessingCount')) or 0
local snapshottedAwaitingPersistCount = tonumber(redis.call('HGET', roomMetaDataHashKey, 'snapshottedAwaitingPersistCount')) or 0
local completedProcessingCount = tonumber(redis.call('HGET', roomMetaDataHashKey, 'completedProcessingCount')) or 0 
local totalEventCount = completedProcessingCount + snapshottedAwaitingPersistCount + inflightAwaitingProcessingCount +persistedAwaitingSnapshotCount

local currentTotal = 0

-- Get snapshot event count
local snapshotEventCount = tonumber(redis.call('HGET', roomMetaDataHashKey, 'snapshotTotalEventCount')) or 0

-- Get all snapshot data and reset the ttl
local ttlSet = redis.call('EXPIRE', cachedsnapshotHashKey, 3600)

local snapshots = redis.call('HGETALL', cachedsnapshotHashKey)
local snapshotPairCount = #snapshots / 2

currentTotal = currentTotal + snapshotEventCount

-- Flattened debug array for Redis compatibility
-- [stage, totalEventCount, snapshotEventCount, snapshotPairCount, ttlSet, persistedEventCount, inflightEventCount, mismatch]

    local debug_info = {}

if totalEventCount - currentTotal == 0 then
    debug_info = {'snapshots_only', totalEventCount, currentTotal, snapshotEventCount, snapshotPairCount, ttlSet, 0, 0, 0}
    return {1, snapshots, {}, {}, debug_info}
else
    local persistedAwaitingSnapshotEvents = redis.call('HGETALL', persistedAwaitingSnapshotHashKey)
    currentTotal = currentTotal + persistedAwaitingSnapshotCount
    
    if totalEventCount - currentTotal == 0 then
        debug_info = {'snapshots_and_persisted', totalEventCount, currentTotal, snapshotEventCount, snapshotPairCount, ttlSet, persistedAwaitingSnapshotCount, 0, 0}
        return {1, snapshots, persistedAwaitingSnapshotEvents, {}, debug_info}
    else
        local inflightAwaitingProcessingEvents = redis.call('HGETALL', inflightAwaitingProcessingHashKey)
        currentTotal = currentTotal + inflightAwaitingProcessingCount
        
        if totalEventCount - currentTotal == 0 then
            debug_info = {'complete_with_inflight', totalEventCount, currentTotal, snapshotEventCount, snapshotPairCount, ttlSet, persistedAwaitingSnapshotCount, inflightAwaitingProcessingCount, 0}
            return {1, snapshots, persistedAwaitingSnapshotEvents, inflightAwaitingProcessingEvents, debug_info}
        else
            -- CRITICAL: Data mismatch detected
            local mismatch = totalEventCount - currentTotal
            debug_info = {'ERROR_MISMATCH', totalEventCount, currentTotal, snapshotEventCount, snapshotPairCount, ttlSet, persistedAwaitingSnapshotCount, inflightAwaitingProcessingCount, mismatch}
            
            -- Return minimal data with full debug info to investigate
            return {1, snapshots, persistedAwaitingSnapshotEvents, inflightAwaitingProcessingEvents, debug_info}
        end
    end
end
`;
