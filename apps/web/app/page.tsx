import Link from 'next/link';
import { SiteHeader } from '@/components/site-header';

const sample = [
  { role: 'cliente', text: '¿Tienen el casco urbano?' },
  { role: 'atiendo', text: 'Mirá, el Casco urbano está $ 45.000 y hay stock. ¿Te armo el pedido?' },
  { role: 'cliente', text: 'Dale, uno.' },
  { role: 'atiendo', text: 'Listo. Quedó anotado a tu nombre para retirar en Pellegrini 1234.' },
];

export default function HomePage() {
  return (
    <main>
      <SiteHeader />
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 md:grid-cols-[1.1fr_0.9fr] md:px-8 md:pt-10">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-moss">Para comercios de barrio</p>
          <h1 className="serif mt-3 text-5xl leading-[1.05] font-medium tracking-tight md:text-6xl">
            Tu negocio atiende solo. Vos ves los pedidos.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Atiendo responde en español rioplatense, consulta stock y precios, arma pedidos y reserva turnos. Pensado
            para una bicicletería, una dietética o cualquier local que hoy contesta el teléfono a los saltos.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/demo" className="rounded-full bg-moss px-5 py-3 text-sm font-medium text-white">
              Hablar con Bicicletería Sur
            </Link>
            <Link href="/panel" className="rounded-full border border-line bg-card px-5 py-3 text-sm font-medium">
              Abrir el panel del local
            </Link>
          </div>
        </div>
        <div className="rounded-[28px] border border-line bg-card p-4 shadow-[0_20px_50px_rgba(28,25,21,0.06)]">
          <div className="mb-4 flex items-center justify-between px-2">
            <div>
              <p className="text-sm font-medium">Bicicletería Sur</p>
              <p className="text-xs text-muted">Rosario · Av. Pellegrini 1234</p>
            </div>
            <span className="rounded-full bg-paper px-2 py-1 text-xs text-moss">en línea</span>
          </div>
          <div className="space-y-3">
            {sample.map((message) => (
              <div key={message.text} className={message.role === 'cliente' ? 'flex justify-end' : 'flex justify-start'}>
                <p
                  className={
                    message.role === 'cliente'
                      ? 'max-w-[85%] rounded-2xl rounded-br-md bg-moss-dark px-3 py-2 text-sm text-white'
                      : 'max-w-[85%] rounded-2xl rounded-bl-md bg-paper px-3 py-2 text-sm'
                  }
                >
                  {message.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-20 md:grid-cols-3 md:px-8">
        {[
          ['Consulta real', 'Precios y stock salen del catálogo. Si no hay, lo dice. No inventa un número para quedar bien.'],
          ['Pedido o turno', 'Arma el pedido, descuenta stock y reserva el primer hueco libre del taller. Queda en el panel.'],
          ['Pasa con una persona', 'Si el cliente lo pide, la conversación queda marcada y el agente se corre.'],
        ].map(([title, body]) => (
          <article key={title} className="rounded-3xl border border-line bg-card p-5">
            <h2 className="serif text-2xl font-medium">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
          </article>
        ))}
      </section>
      <footer className="border-t border-line px-5 py-6 text-sm text-muted md:px-8">
        Proyecto de portfolio. La demo corre con un modelo determinista; un proveedor compatible con OpenAI se enchufa por variables de entorno.
      </footer>
    </main>
  );
}
