import { error } from '@sveltejs/kit';

export const getText = (formData: FormData, name: string) => {
	const value = formData.get(name);

	if (typeof value !== 'string' || !value.trim()) {
		error(400, `Missing ${name}`);
	}

	return value.trim();
};
