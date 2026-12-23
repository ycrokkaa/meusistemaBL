import { h, campo, formulario, avisar } from '../dom.js';
import { quemSou, trocarSenha, entrarNaCampanha } from '../banco.js';

export function telaConta() {
  const senha = (name, autocomplete) => h('input', { name, type: 'password', autocomplete, required: true, minLength: 6 });
  return {
    titulo: 'Conta',
    conteudo: h('section', { className: 'folha estreita' },
      h('h1', {}, quemSou().usuario),
      h('h2', {}, 'Trocar a senha'),
      formulario({
        botao: 'Trocar senha',
        enviar: async (d) => {
          await trocarSenha(d.get('atual'), d.get('nova'));
          avisar('Senha trocada.');
          location.hash = '#/';
        },
      }, campo('Senha atual', senha('atual', 'current-password')), campo('Senha nova', senha('nova', 'new-password'), 'Pelo menos 6 caracteres.'))),
  };
}

// Link de convite: entra e troca o endereço pelo da campanha. Sem login, a tela de entrar aparece antes e o link continua valendo.
export async function telaConvite(codigo) {
  const id = await entrarNaCampanha(codigo);
  location.replace(`#/campanha/${id}`);
  return { conteudo: [] };
}
