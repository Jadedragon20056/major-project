const ignored = new Set('a an the of in i my to is was were for and it at why how do does can did me what you we this that am on by please tell attendance help employee employees system about when with have has be get if any today'.split(' '));

function tokens(text) {
  return new Set((text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(word => !ignored.has(word)));
}

// Index entire passages once. Terms found in fewer passages receive more weight.
export function createHelpSearch(markdown) {
  const docs = markdown.trim().split(/^## /m).filter(Boolean).map(section => {
    const [title, keywords, citation, ...body] = section.trim().split('\n');
    const answer = body.join('\n').trim();
    return { title, source: citation.replace(/^Source: /, ''), answer,
      terms: tokens(title + ' ' + keywords.replace(/^Search: /, '')), body: tokens(answer) };
  });
  const frequency = new Map();
  for (const doc of docs) {
    for (const term of new Set([...doc.terms, ...doc.body])) {
      frequency.set(term, (frequency.get(term) || 0) + 1);
    }
  }
  return question => {
    const words = tokens(question);
    const ranked = docs.map(doc => {
      let score = 0;
      for (const term of words) {
        const weight = Math.log(1 + docs.length / (frequency.get(term) || 1));
        if (doc.terms.has(term)) score += 2 * weight;
        else if (doc.body.has(term)) score += 0.5 * weight;
      }
      return { doc, score };
    }).sort((a, b) => b.score - a.score);
    const best = ranked[0];
    if (!best || best.score < 3 || best.score < 1.15 * (ranked[1]?.score || 0)) {
      return {answer: 'I couldn’t identify one matching guide section. Try asking about a repeat scan, work area, late arrival, face registration, or report export.'};
    }
    const { title, source, answer } = best.doc;
    return { title, source, answer };
  };
}
