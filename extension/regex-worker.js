let cachedUrls = [];
self.onmessage = ({data}) => {
  if (Array.isArray(data.urls)) cachedUrls = data.urls;
  if (data.pattern === undefined) return;
  try {
    const expression = new RegExp(data.pattern);
    const indices = [];
    for (let index = 0; index < cachedUrls.length; index++) {
      if (expression.test(cachedUrls[index])) indices.push(index);
    }
    self.postMessage({token: data.token, indices});
  } catch (error) {
    self.postMessage({token: data.token, error: error.message});
  }
};
