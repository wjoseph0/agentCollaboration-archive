import Pocketbase from 'pocketbase';
import { writable } from 'svelte/store';

export const POCKETBASE_URL = 'https://wjoseph0.cloud';

export const pb = new Pocketbase(POCKETBASE_URL);

export const currentUser = writable(pb.authStore.model);

pb.authStore.onChange(() => {
	currentUser.set(pb.authStore.model);
});
