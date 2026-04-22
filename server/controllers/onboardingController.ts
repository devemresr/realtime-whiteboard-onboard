import Redis from 'ioredis';
import { Request, Response } from 'express';
import { OnboardingService } from '../services/onboardingService/onboardingService';

export function createOnboardingController(redis: Redis) {
	return async function onboardingController(req: Request, res: Response) {
		try {
			const onboardingServiceI = new OnboardingService(redis);
			const { drawing: drawingData, event: eventData } =
				await onboardingServiceI.getData();

			return res.status(200).json({ drawingData, eventData });
		} catch (err: any) {
			console.error('Onboarding error:', err);
			res.status(500).json({ error: 'Failed to initialize onboarding' });
		}
	};
}
