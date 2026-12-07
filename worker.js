
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Serve upload.html at the root URL
    if (url.pathname === "/") {
      return Response.redirect(
        `${url.origin}/upload.html`,
        302
      );
    }

    // Serve existing static files
    return env.ASSETS.fetch(request);
  }
};
