// Desenha o olho do perfil: cada pull request aceito em projeto de outra pessoa
// vira um fio de luz. Também refaz a lista do README. Sem dependências.
import { readFileSync, writeFileSync } from 'node:fs';

const LOGIN = 'arthurMPBBY';
const MAX_LINHAS = 12;
// Aceitos sem o botão de merge: o dono pôs o commit direto na main e o PR não consta como aceito.
const DIRETO_NA_MAIN = [
  ['crmne', 'zapfast', 1761], // f745e95
  ['crmne', 'zapfast', 1762], // 98c33ac
];
const aqui = (nome) => new URL(nome, import.meta.url);
const descricoes = JSON.parse(readFileSync(aqui('descricoes.json'), 'utf8'));

// ---------- dados ----------
async function buscar() {
  const query = `query($q: String!, $depois: String) {
    search(query: $q, type: ISSUE, first: 100, after: $depois) {
      pageInfo { hasNextPage endCursor }
      nodes { ... on PullRequest { number title url mergedAt repository { nameWithOwner name stargazerCount isPrivate } } }
    }
  }`;
  const chamar = async (query, variables) => {
    const resposta = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    const corpo = await resposta.json();
    if (!resposta.ok || corpo.errors) throw new Error(JSON.stringify(corpo.errors ?? corpo));
    return corpo.data;
  };
  const prs = [];
  let depois = null;
  do {
    const { search } = await chamar(query, { q: `is:pr is:merged is:public author:${LOGIN} -user:${LOGIN}`, depois });
    prs.push(...search.nodes.filter((pr) => pr.repository && !pr.repository.isPrivate));
    depois = search.pageInfo.hasNextPage ? search.pageInfo.endCursor : null;
  } while (depois);
  for (const [dono, nome, numero] of DIRETO_NA_MAIN) {
    const { repository } = await chamar(
      `query($dono: String!, $nome: String!, $numero: Int!) {
        repository(owner: $dono, name: $nome) { pullRequest(number: $numero) { number title url mergedAt repository { nameWithOwner name stargazerCount isPrivate } } }
      }`,
      { dono, nome, numero },
    );
    const pr = repository.pullRequest;
    if (!prs.some((outro) => outro.url === pr.url)) prs.push(pr);
  }
  return prs;
}

function agrupar(prs) {
  const projetos = new Map();
  for (const pr of prs) {
    const { nameWithOwner: id, name, stargazerCount } = pr.repository;
    if (!projetos.has(id)) projetos.set(id, { id, nome: name.replace(/-+$/, ''), estrelas: stargazerCount, prs: [] });
    projetos.get(id).prs.push({ url: pr.url, numero: pr.number, texto: descricoes[`${id}#${pr.number}`] ?? pr.title });
  }
  for (const p of projetos.values()) p.prs.sort((a, b) => a.numero - b.numero);
  return [...projetos.values()].sort((a, b) => b.estrelas - a.estrelas || a.id.localeCompare(b.id));
}

// ---------- desenho ----------
const xml = (s) => s.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const curto = (s, n) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('').trimEnd()}…` : s);
// Arredonda para baixo, para o desenho não mudar a cada estrela nova.
const estrelas = (n) => {
  if (n >= 1000) return `${(Math.floor(n / 100) / 10).toLocaleString('pt-BR')} mil estrelas`;
  return n >= 100 ? `mais de ${Math.floor(n / 100) * 100} estrelas` : '';
};
const n1 = (v) => Number(v.toFixed(1));
const TAU = Math.PI * 2;

// Sorteio com semente: o desenho só muda quando os dados mudam.
function sorteio(semente) {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function iris(cx, cy, R) {
  const rnd = sorteio(7);
  const ponto = (r, a) => `${n1(cx + r * R * Math.cos(a))} ${n1(cy + r * R * Math.sin(a))}`;
  // Cada mecha junta fios na raiz e os abre na ponta, com a mesma ondulação.
  const camada = (mechas, fios, dentro, fora, cores, largura) => {
    const porCor = cores.map(() => '');
    for (let m = 0; m < mechas; m++) {
      const base = ((m + rnd() * 0.7) / mechas) * TAU;
      const onda = (rnd() - 0.5) * 0.24;
      const alcance = fora - rnd() * 0.12;
      const inicio = dentro + rnd() * 0.05;
      for (let f = 0; f < fios; f++) {
        const lado = (f / (fios - 1) - 0.5) * (TAU / mechas);
        const fim = alcance - Math.abs(lado) * 0.4 - rnd() * 0.05;
        const passo = (fim - inicio) / 3;
        const cor = Math.min(cores.length - 1, Math.floor(rnd() * cores.length));
        porCor[cor] += `M${ponto(inicio, base + lado * 1.05)}C${ponto(inicio + passo, base + lado * 0.45 + onda * 0.3)} ${ponto(inicio + 2 * passo, base + lado * 0.3 + onda)} ${ponto(fim, base + lado * 1.15 + onda * 0.55)}`;
      }
    }
    return porCor.map((d, i) => `<path d="${d}" stroke="${cores[i]}" stroke-width="${largura}"/>`).join('');
  };
  return `<circle cx="${cx}" cy="${cy}" r="${n1(R * 1.03)}" fill="url(#fundo)"/>
<g fill="none" stroke-linecap="round">
<g class="vai a">${camada(46, 9, 0.6, 1.02, ['#1f5054', '#2f7a78', '#4a9c94'], 0.8)}</g>
<g class="vai b">${camada(38, 8, 0.52, 0.98, ['#3b8d88', '#5fbdb0', '#245f66'], 0.7)}</g>
<g class="vai c">${camada(44, 9, 0.36, 0.8, ['#8a4d1e', '#cf7d33', '#c9763a'], 0.8)}</g>
<g class="vai a">${camada(36, 7, 0.35, 0.68, ['#eba25a', '#cf7d33', '#f5c78f'], 0.6)}</g>
</g>
<circle cx="${cx}" cy="${cy}" r="${n1(R * 0.5)}" fill="url(#pupila)"/>`;
}

function desenhar(projetos, { largura, altura, cx, cy, R, linhaY, passo, textoX, rota, corNome, corTexto, limite }) {
  const total = projetos.reduce((s, p) => s + p.prs.length, 0);
  const visiveis = projetos.slice(0, MAX_LINHAS);
  const resto = projetos.length - visiveis.length;
  let fios = '';
  let luzes = '';
  let textos = '';
  let k = 0;
  const quantos = visiveis.reduce((s, p) => s + p.prs.length, 0);
  visiveis.forEach((p, i) => {
    const y = linhaY + i * passo;
    p.prs.forEach((_, j) => {
      const d = rota({ i, k, quantos, n: visiveis.length, y: y + (j - (p.prs.length - 1) / 2) * 5 });
      fios += `<path d="${d}"/>`;
      // Tempos que não se repetem juntos, para a luz nunca parecer uma fila.
      luzes += `<path d="${d}" pathLength="100" style="animation-duration:${n1(5 + ((k * 1.7) % 3.4))}s;animation-delay:-${n1((k * 2.3) % 8)}s"/>`;
      k++;
    });
    const fama = estrelas(p.estrelas);
    const mais = p.prs.length > 1 ? ` (+${p.prs.length - 1})` : '';
    textos += `<circle cx="${textoX - 12}" cy="${y}" r="3" fill="#eba25a"/><text x="${textoX}" y="${y - 2}" class="nome">${xml(curto(p.nome, 34))}${fama ? `<tspan dx="8" class="fama">${fama}</tspan>` : ''}</text><text x="${textoX}" y="${y + 15}" class="fez">${xml(curto(p.prs[0].texto, limite - mais.length) + mais)}</text>`;
  });
  if (resto > 0) textos += `<text x="${textoX}" y="${linhaY + visiveis.length * passo}" class="fez">e mais ${resto} ${resto === 1 ? 'projeto' : 'projetos'}</text>`;
  const fonte = (peso) => readFileSync(aqui(`mona-sans-latin-${peso}-normal.woff2`)).toString('base64');
  const rotulo = `${total} pull requests aceitos em ${projetos.length} projetos: ${projetos.map((p) => p.nome).join(', ')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}" width="${largura}" height="${altura}" role="img" aria-label="${xml(rotulo)}">
<defs>
<radialGradient id="fundo"><stop offset=".45" stop-color="#2a1608"/><stop offset=".72" stop-color="#0c2023"/><stop offset=".97" stop-color="#081418"/><stop offset="1" stop-color="#06080a"/></radialGradient>
<radialGradient id="pupila"><stop offset=".74" stop-color="#040506"/><stop offset="1" stop-color="#040506" stop-opacity="0"/></radialGradient>
</defs>
<style>
@font-face{font-family:Mona;font-weight:400;src:url(data:font/woff2;base64,${fonte(400)}) format("woff2")}
@font-face{font-family:Mona;font-weight:700;src:url(data:font/woff2;base64,${fonte(700)}) format("woff2")}
text{font-family:Mona,system-ui,sans-serif}
.nome{font-size:${corNome}px;font-weight:700;fill:#eceee8}
.fez{font-size:${corTexto}px;fill:#a4ada8}
.fama{font-size:${corTexto - 1}px;font-weight:400;fill:#eba25a}
.vai{transform-origin:${cx}px ${cy}px;animation:vai 9s ease-in-out infinite alternate}
.b{animation-duration:13s;animation-direction:alternate-reverse}.c{animation-duration:11s}
@keyframes vai{from{transform:rotate(-2.2deg)}to{transform:rotate(2.2deg)}}
.luz path{stroke-dasharray:7 200;stroke-dashoffset:7;animation:luz 6s linear infinite}
@keyframes luz{from{stroke-dashoffset:7}to{stroke-dashoffset:-130}}
@media (prefers-reduced-motion:reduce){.vai{animation:none}.luz{display:none}}
</style>
<rect width="${largura}" height="${altura}" fill="#06080a"/>
${iris(cx, cy, R)}
<g fill="none" stroke="#eba25a" stroke-opacity=".5" stroke-width="1.1">${fios}</g>
<g class="luz" fill="none" stroke="#ffe2bd" stroke-width="2.4" stroke-linecap="round">${luzes}</g>
<text x="${cx}" y="${n1(cy + R * 0.08)}" text-anchor="middle" font-size="${n1(R * 0.36)}" font-weight="700" fill="#eceee8">${total}</text>
<text x="${cx}" y="${n1(cy + R * 0.2)}" text-anchor="middle" font-size="${n1(R * 0.085)}" fill="#a4ada8">PRs aceitos</text>
${textos}
</svg>
`;
}

function largo(projetos) {
  const linhas = Math.min(projetos.length, MAX_LINHAS);
  const passo = 44;
  const altura = Math.max(460, linhas * passo + 56 + (projetos.length > MAX_LINHAS ? 30 : 0));
  const [cx, cy, R] = [222, altura / 2, 196];
  return desenhar(projetos, {
    largura: 880, altura, cx, cy, R, passo, textoX: 530, corNome: 16, corTexto: 13.5, limite: 50,
    linhaY: (altura - (linhas - 1) * passo) / 2,
    rota: ({ k, quantos, y }) => {
      const a = quantos > 1 ? (k / (quantos - 1) - 0.5) * 2.1 : 0;
      const p = (r) => `${n1(cx + r * Math.cos(a))} ${n1(cy + r * Math.sin(a))}`;
      return `M512 ${n1(y)}C450 ${n1(y)} ${p(R * 1.35)} ${p(R)}L${p(R * 0.42)}`;
    },
  });
}

function estreito(projetos) {
  const linhas = Math.min(projetos.length, MAX_LINHAS);
  const passo = 50;
  const [cx, cy, R] = [210, 176, 158];
  const linhaY = 388;
  const altura = linhaY + linhas * passo + (projetos.length > MAX_LINHAS ? 20 : -10);
  return desenhar(projetos, {
    largura: 420, altura, cx, cy, R, passo, linhaY, textoX: 88, corNome: 18, corTexto: 14.5, limite: 44,
    rota: ({ k, quantos, y }) => {
      // Os fios descem juntos pela esquerda e saem um a um; o de fora vai mais longe.
      const x = 58 - (k / Math.max(1, quantos - 1)) * 44;
      const a = Math.PI * (0.44 + 0.36 * (k / Math.max(1, quantos - 1)));
      const p = (r) => `${n1(cx + r * Math.cos(a))} ${n1(cy + r * Math.sin(a))}`;
      return `M70 ${n1(y)}Q${n1(x)} ${n1(y)} ${n1(x)} ${n1(y - 14)}L${n1(x)} ${linhaY - 14}C${n1(x)} ${linhaY - 56} ${p(R * 1.22)} ${p(R)}L${p(R * 0.42)}`;
    },
  });
}

// ---------- README ----------
const md = (s) => xml(s.replace(/\s+/g, ' ')).replace(/[\\`*_[\]|~@#](?!\d+;)/g, (c) => `&#${c.charCodeAt(0)};`);
function lista(projetos) {
  const total = projetos.reduce((s, p) => s + p.prs.length, 0);
  const itens = projetos.flatMap((p) => p.prs.map((pr) => `- **[${md(p.nome)}](${pr.url}):** ${md(pr.texto)}`));
  return `<details>\n<summary>Ver os ${total} PRs aceitos</summary>\n\n${itens.join('\n')}\n\n</details>`;
}

const projetos = agrupar(await buscar());
if (!projetos.length) throw new Error('A busca não trouxe nenhum PR; nada foi alterado.');
writeFileSync(aqui('../assets/olho.svg'), largo(projetos));
writeFileSync(aqui('../assets/olho-celular.svg'), estreito(projetos));
const readme = readFileSync(aqui('../README.md'), 'utf8');
const marcas = /(<!-- prs:inicio -->)[\s\S]*?(<!-- prs:fim -->)/;
if (!marcas.test(readme)) throw new Error('Faltam as marcas prs:inicio e prs:fim no README.');
writeFileSync(aqui('../README.md'), readme.replace(marcas, (_, i, f) => `${i}\n${lista(projetos)}\n${f}`));
console.log(`${projetos.reduce((s, p) => s + p.prs.length, 0)} PRs em ${projetos.length} projetos`);
