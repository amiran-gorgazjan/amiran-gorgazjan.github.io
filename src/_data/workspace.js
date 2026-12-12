const files = [
    { url: '/', name: 'README.md', label: 'Amiran Gorgazjan', icon: 'info' },
    { url: '/pages/cv/', name: 'cv.md', label: 'Curriculum vitae', icon: 'person' },
    { url: '/pages/side-projects/', name: 'side-projects.md', label: 'Side projects', icon: 'code' },
    { url: '/posts/uvicorn-vs-gunicorn/', name: 'uvicorn-vs-gunicorn.md', label: 'Uvicorn vs. Gunicorn' },
    { url: '/posts/signal-based-entity-system/', name: 'signal-based-entity-system.md', label: 'Building a signals-based entity system' },
    { url: '/posts/the-power-of-useselector/', name: 'the-power-of-useSelector.md', label: 'The power of useSelector' },
    { url: '/posts/defeating-procrastination-essay/', name: 'defeating-procrastination.md', label: 'Defeating procrastination' },
].map(file => ({ icon: 'markdown', folder: file.url.split('/')[1], ...file }));

module.exports = {
    files,
    byUrl: Object.fromEntries(files.map(file => [file.url, file])),
    folders: ['pages', 'posts'],
    github: 'https://github.com/amiran-gorgazjan',
    repository: 'https://github.com/amiran-gorgazjan/amiran-gorgazjan.github.io',
};
