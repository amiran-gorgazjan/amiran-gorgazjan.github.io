const { execFileSync } = require("node:child_process");
const syntaxHighlight = require("@11ty/eleventy-plugin-syntaxhighlight");

module.exports = function(eleventyConfig) {
    eleventyConfig.setServerOptions({ port: 8081 });

    eleventyConfig.on('eleventy.before', () => {
        execFileSync("bun", ["run", "build-terminal"], { stdio: "inherit" });
        execFileSync("bun", ["run", "build-molecular-dynamics"], { stdio: "inherit" });
        execFileSync("bun", ["run", "build-molecular-dynamics-worker"], { stdio: "inherit" });
    });

    eleventyConfig.ignores.add("src/sideprojects/two-rivers/**");
    eleventyConfig.ignores.add("src/sideprojects/caverite/**");
    eleventyConfig.addWatchTarget("./src/");

    eleventyConfig.addPassthroughCopy("src/styles");
    eleventyConfig.addPassthroughCopy("src/workspace.js");
    eleventyConfig.addPassthroughCopy("src/desktop.js");
    eleventyConfig.addPassthroughCopy("src/images");
    eleventyConfig.addPassthroughCopy("src/tests");
    eleventyConfig.addPassthroughCopy("src/modules/**/*.{wav,mp3,ogg}");
    // Copy the standalone demos as-is, including their HTML.
    eleventyConfig.ignores.add("src/sideprojects/molecular-dynamics-js/**");
    eleventyConfig.ignores.add("src/sideprojects/predator-prey/**");
    eleventyConfig.addPassthroughCopy({
        "src/sideprojects/molecular-dynamics-js/public": "sideprojects/molecular-dynamics-js",
    });
    eleventyConfig.addPassthroughCopy("src/sideprojects/predator-prey");
    // eleventyConfig.addPassthroughCopy("build");
    eleventyConfig.addPlugin(syntaxHighlight);

    return {
        markdownTemplateEngine: "njk",
    }
};
