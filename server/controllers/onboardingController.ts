import Redis from 'ioredis';
import { Request, Response } from 'express';
import { onboardingService } from '../services/createOnboarding';
import { OnboardingService } from '../services/onboardingService/OnboardingService';

export function createOnboardingController(redis: Redis) {
	return async function onboardingController(req: Request, res: Response) {
		try {
			// const onboardingServiceI = await onboardingService(redis);
			// const messages = await onboardingServiceI.getData();
			const onboardingServiceI = new OnboardingService(redis);
			const messages = await onboardingServiceI.getData();

			return res.status(200).json({ data: messages });
		} catch (err: any) {
			console.error('Onboarding error:', err);
			res.status(500).json({ error: 'Failed to initialize onboarding' });
		}
	};
}
