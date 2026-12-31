// Conserve assets/ entre deux déploiements, pour ne pas tout retélécharger depuis Poly Haven.
module.exports = {
  onPreBuild: ({ utils }) => utils.cache.restore('./assets'),
  onPostBuild: ({ utils }) => utils.cache.save('./assets'),
};
