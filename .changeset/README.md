# Changesets

パッケージに変更を入れる PR では `pnpm changeset` で変更の説明を足す（patch / minor / major を選ぶ）。
main に入ると Release のワークフローが「Version Packages」の PR を作り、それをマージすると GitHub Packages に出る。
