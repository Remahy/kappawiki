# Magika's model

[Magika](https://github.com/google/magika) recognizes text files. These files are its trained model, made by Google (see `LICENSE`).

They are kept here because Magika otherwise downloads them from Google every time the site starts.

`npm run check-magika` tells whether there is a newer version of Magika or its model.

To update both, for a PR:

```sh
npm run update-magika
npm test
```
