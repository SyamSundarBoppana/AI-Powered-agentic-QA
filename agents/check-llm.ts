import './common'; // loads .env
import { checkLlm } from './llm';

checkLlm().then((r) => {
  if (r.ok) console.log(`LLM ready: model=${r.model} tokens in=${r.inputTokens} out=${r.outputTokens}`);
  else { console.error(`LLM NOT ready: model=${r.model} mode=${r.mode} reason=${r.reason}`); process.exitCode = 1; }
});
