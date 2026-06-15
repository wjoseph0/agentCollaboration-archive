import Pocketbase from 'pocketbase';
import Stripe from 'stripe';
import {
	POCKETBASE_ADMIN_EMAIL,
	POCKETBASE_ADMIN_PASSWORD,
	STRIPE_SECRET_KEY,
	STRIPE_WEBHOOK_SECRET
} from '$env/static/private';
import { POCKETBASE_URL } from '$lib/pocketbase';
import dayjs from 'dayjs';

export async function POST({ request }) {
	const pb = new Pocketbase(POCKETBASE_URL);
	const stripe = new Stripe(STRIPE_SECRET_KEY);
	const endpointSecret = STRIPE_WEBHOOK_SECRET;
	const payload = await request.text();
	const sig = request.headers.get('stripe-signature');
	try {
		if (!sig) {
			return new Response('', { status: 400 });
		}
		const event = await stripe.webhooks.constructEventAsync(payload, sig, endpointSecret);
		switch (event.type) {
			case 'invoice.paid': {
				await pb.admins.authWithPassword(POCKETBASE_ADMIN_EMAIL, POCKETBASE_ADMIN_PASSWORD);
				const expirationDate = dayjs.unix(event.data.object.lines.data[0].period.end);
				const expirationDatePlusTwoDays = expirationDate.add(2, 'day').format();
				const customer = await stripe.customers.retrieve(event.data.object.customer);
				const user = await pb.collection('users').getFirstListItem(`email='${customer.email}'`);
				try {
					const subscriber = await pb
						.collection('subscribers')
						.getFirstListItem(`agent='${user.id}'`);
					await pb
						.collection('subscribers')
						.update(subscriber.id, { expiration: expirationDatePlusTwoDays, trial: false });
				} catch (err) {
					await pb
						.collection('subscribers')
						.create({ agent: user.id, expiration: expirationDatePlusTwoDays });
				}
				pb.authStore.clear();
				break;
			}
			default:
				break;
		}
		return new Response('', { status: 200 });
	} catch (err) {
		return new Response(`${err}`, { status: 400 });
	}
}
