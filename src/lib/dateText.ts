export const getDateText = (date: Date) =>
	date.toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
