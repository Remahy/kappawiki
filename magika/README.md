# Magika's model

[Magika](https://github.com/google/magika) recognizes text files. These files are its trained model, version `standard_v3_3`, made by Google (see `LICENSE`).

They are kept here because Magika otherwise downloads them from Google every time the site starts.

When updating the `magika` package, check `MODEL_VERSION` in `node_modules/magika/dist/mjs/magika.js`. If it changed, replace all three files with the ones from `https://google.github.io/magika/models/<version>/`:

- `config.min.json`
- `model.json`
- `group1-shard1of1.bin`
