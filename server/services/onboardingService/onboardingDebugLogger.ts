import {
	OnboardingDataTuple,
	OnboardingDebugInfo,
	DebugArrayTuple,
} from './onboardingTypes';

export class DebugLogger {
	private parseDebugInfo(debugArray: DebugArrayTuple): OnboardingDebugInfo {
		return {
			stage: debugArray[0] as OnboardingDebugInfo['stage'],
			totalEventCount: debugArray[1],
			currentTotal: debugArray[2],
			snapshotEventCount: debugArray[3],
			snapshotPairCount: debugArray[4],
			ttlSet: debugArray[5],
			persistedEventCount: debugArray[6],
			inflightEventCount: debugArray[7],
			mismatch: debugArray[8],
		};
	}

	log(result: OnboardingDataTuple): OnboardingDebugInfo {
		const [metaDataExists, snapshots, persisted, inflight, debugArray] = result;

		if (metaDataExists === 0) {
			console.error(
				'[ONBOARDING] Room metadata missing - retrying initialization'
			);
			return this.parseDebugInfo(debugArray);
		}

		const debug = this.parseDebugInfo(debugArray);

		// Only log errors and warnings, not full debug info every time
		if (debug.stage === 'ERROR_MISMATCH') {
			console.error(
				`[ONBOARDING] Event mismatch - Expected: ${debug.totalEventCount}, Found: ${debug.currentTotal}, Missing: ${debug.mismatch}`
			);
		} else if (debug.mismatch > 0) {
			console.warn(
				`[ONBOARDING] Minor event discrepancy: ${debug.mismatch} events`
			);
		}

		// Optional: Enable verbose logging via environment variable
		if (process.env.DEBUG_ONBOARDING === 'true') {
			this.logVerbose(debug, snapshots, persisted, inflight);
		}

		return debug;
	}

	private logVerbose(
		debug: OnboardingDebugInfo,
		snapshots: string[],
		persisted: string[],
		inflight: string[]
	): void {
		console.log('=== ONBOARDING DEBUG ===');
		console.log(`Stage: ${debug.stage}`);
		console.log(
			`Events: ${debug.currentTotal}/${debug.totalEventCount} (${debug.mismatch === 0 ? '✓' : '✗'})`
		);
		console.log(
			`Breakdown: Snapshots=${debug.snapshotEventCount} (${debug.snapshotPairCount} pairs), Persisted=${debug.persistedEventCount}, Inflight=${debug.inflightEventCount}`
		);
		console.log(`TTL: ${debug.ttlSet === 1 ? 'Set' : 'Failed'}`);
		console.log(
			`Arrays: Snapshots=${snapshots.length / 2}, Persisted=${persisted.length}, Inflight=${inflight.length}`
		);
		console.log('========================\n');
	}
}
