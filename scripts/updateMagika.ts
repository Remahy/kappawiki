import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const FOLDER = 'magika';
const isOnlyChecking = process.argv.includes('--check');

const compareVersions = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

const npm = (...args: string[]) => execFileSync('npm', args, { encoding: 'utf8' });

const getNewVersion = () => {
	const installed = (
		JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: { magika: string } }
	).dependencies.magika;
	const times = JSON.parse(npm('view', 'magika', 'time', '--json')) as Record<string, string>;
	const minimumDays = Number(npm('config', 'get', 'min-release-age')) || 0;
	const newestAllowed = Date.now() - minimumDays * 24 * 60 * 60 * 1000;

	const newest = Object.keys(times)
		.filter(
			(version) => /^\d+\.\d+\.\d+$/.test(version) && Date.parse(times[version]) <= newestAllowed
		)
		.sort(compareVersions)
		.at(-1);

	return newest && compareVersions(newest, installed) > 0 ? newest : null;
};

const download = async (url: string) => {
	const res = await fetch(url);
	if (!res.ok) {
		throw new Error(`${url} answered ${res.status}.`);
	}
	return Buffer.from(await res.arrayBuffer());
};

const downloadModel = async () => {
	const { MagikaNode } = await import('magika/node');
	const getFile = async (name: string) =>
		[
			name,
			await download(`https://google.github.io/magika/models/${MagikaNode.MODEL_VERSION}/${name}`),
		] as const;

	const model = await getFile('model.json');
	const { weightsManifest } = JSON.parse(model[1].toString()) as {
		weightsManifest: { paths: string[] }[];
	};
	const weights = weightsManifest.flatMap(({ paths }) => paths);

	return new Map([
		model,
		...(await Promise.all(['config.min.json', ...weights].map((name) => getFile(name)))),
	]);
};

const isModelFile = (name: string) => name.endsWith('.json') || name.endsWith('.bin');

const newVersion = getNewVersion();

if (newVersion && isOnlyChecking) {
	console.log(`magika ${newVersion} is out. Run "npm run update-magika".`);
	process.exit(1);
}

if (newVersion) {
	npm('install', '--save-exact', `magika@${newVersion}`);
	console.log(`Updated magika to ${newVersion}.`);
}

const files = await downloadModel();
const existing = readdirSync(FOLDER).filter(isModelFile);
const removed = existing.filter((name) => !files.has(name));
const changed = [...files].filter(
	([name, content]) =>
		!existing.includes(name) || !content.equals(readFileSync(`${FOLDER}/${name}`))
);

if (!removed.length && !changed.length) {
	console.log('The model is up to date.');
	process.exit();
}

if (isOnlyChecking) {
	console.log('The model has changed. Run "npm run update-magika".');
	process.exit(1);
}

changed.forEach(([name, content]) => writeFileSync(`${FOLDER}/${name}`, content));
removed.forEach((name) => rmSync(`${FOLDER}/${name}`));
console.log(`Updated the model: ${[...changed.map(([name]) => name), ...removed].join(', ')}.`);
console.log('Run "npm test" before you commit.');
