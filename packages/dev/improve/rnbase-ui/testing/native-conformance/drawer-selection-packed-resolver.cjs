module.exports = (request, options) =>
  options.defaultResolver(
    request,
    /^@rnbase-ui\/(?:react|utils)(?:\/|$)/.test(request)
      ? { ...options, basedir: process.env.DRAWER_SELECTION_RUN }
      : options,
  );
