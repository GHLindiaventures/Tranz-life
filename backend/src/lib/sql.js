// Small SQL helpers shared by the repos.

// words from a search box as a LIKE pattern that matches them anywhere: % and _ typed by someone stay plain text
const likeText = s => `%${String(s).replace(/[\\%_]/g, '\\$&')}%`;

export { likeText };
