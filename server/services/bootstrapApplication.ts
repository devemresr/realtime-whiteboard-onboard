import { REDIS_CLIENTS } from '../constants/RedisConstants';
import { createOnboardingController } from '../controllers/onboardingController';
import { RedisFactory } from './redis/redisFactory';
import { Express } from 'express';

export async function bootstrapApplication(app: Express) {
	const redisMain = await RedisFactory.createClient(
		{ port: 6379 },
		REDIS_CLIENTS.MAIN,
	);
	redisMain.on('error', (err) => console.error('redisMain', err));

	app.get(
		'/onboard/:roomId',
		createOnboardingController(redisMain.getClient()),
	);
}
