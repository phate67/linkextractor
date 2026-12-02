self.onmessage = ({data}) => {
  try {
    const expression = new RegExp(data.pattern);
    self.postMessage({indices: data.urls.flatMap((url, index) => expression.test(url) ? [index] : [])});
  } catch (error) { self.postMessage({error: error.message}); }
};
