import { rotuloDoMes } from "@/lib/resultados";

const primeiraMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Escolhe o mês e baixa o PDF de resultados do cliente. É um formulário comum (GET): o navegador baixa o arquivo e a tela continua aqui.
export function BaixarResultados({ slug, nomeCliente, meses }: { slug: string; nomeCliente: string; meses: string[] }) {
  return (
    <section className="resultados-pdf" aria-labelledby="t-resultados-pdf">
      <h2 id="t-resultados-pdf" className="resultados-pdf-titulo">
        Relatório de resultados em PDF
      </h2>
      {meses.length === 0 ? (
        <p className="dica-secao">
          O relatório mensal fica disponível quando o Google tiver contado todos os dias de um mês para {nomeCliente}. Assim ele nunca sai com dia faltando.
        </p>
      ) : (
        <>
          <p className="dica-secao">
            Um PDF com as aparições, ligações, pedidos de rota e cliques no site do mês, a comparação com o mês anterior quando existir, as avaliações respondidas e a posição no Google Maps. Está pronto para enviar ao cliente.
          </p>
          <form method="get" action={`/clientes/${slug}/resultados.pdf`} className="resultados-pdf-form">
            <div className="resultados-pdf-campo">
              <label htmlFor="resultados-mes">Mês</label>
              <select id="resultados-mes" name="mes" defaultValue={meses[0]}>
                {meses.map((m) => (
                  <option key={m} value={m}>
                    {primeiraMaiuscula(rotuloDoMes(m))}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primario">
              Baixar PDF
            </button>
          </form>
        </>
      )}
    </section>
  );
}
