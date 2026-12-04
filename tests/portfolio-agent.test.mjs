import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createPortfolioChat } from '../api/_chat-handler.mjs';
import { readPortfolio } from '../api/_portfolio-context.mjs';

const site = 'https://gonzalopontnau.vercel.app';
const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const portfolio = readPortfolio(page);

function request(body) {
  return new Request(site + '/api/portfolio-chat', {
    method: 'POST',
    headers: { Origin: site, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

test('the reported LinkedIn question reaches the model with the actual profile and returns a usable action', async () => {
  const chat = createPortfolioChat({
    getKey: () => 'test-provider-token',
    getPortfolio: () => portfolio,
    logError: () => {},
    fetcher: async (target, options) => {
      const { messages, response_format: format } = JSON.parse(options.body);
      assert.match(messages[0].content, /https:\/\/(?:www\.)?linkedin\.com\/in\/gonzalopontnau/);
      assert.equal(format.type, 'json_schema');
      assert.equal(format.json_schema.strict, true);
      return Response.json({ choices: [{ message: { content: JSON.stringify({
        mode: 'delivery',
        answer: 'El perfil de Gonzalo es https://www.linkedin.com/in/gonzalopontnau',
        language: 'es',
        actions: ['linkedin'],
        readMore: [],
        scrollTo: 'none'
      }) } }] });
    }
  });
  const response = await chat(request({ question: 'Cual es el perfil de linkedin', language: 'es' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { answer: 'Acá tenés.', language: 'es', actions: ['linkedin'], scrollTo: null });
});
