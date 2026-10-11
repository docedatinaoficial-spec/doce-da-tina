import { LockKeyhole, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from './empty-state';
import { navigation } from './navigation';
export function ModulePage({ section }: { section: (typeof navigation)[number]['to'] }) {
 const item = navigation.find(n => n.to === section);
 if (!item) return null;
 const settings = section === '/configuracoes';
 return <div className="page-content"><div className="page-heading"><div><div className="eyebrow">SEU NEGÓCIO</div><h1>{item.label}</h1><p>{item.description}</p></div><Button disabled title="Disponível após a conexão dos dados"><Plus />{settings ? 'Salvar alterações' : 'Novo registro'}</Button></div>
 <div className="stage-notice"><LockKeyhole size={17}/><span>{settings ? 'Conta e acesso seguro serão configurados na próxima etapa.' : 'Esta seção ainda não está conectada. Nenhum registro foi cadastrado.'}</span><span className="stage-tag">Estrutura inicial</span></div>
 {settings ? <div className="settings-layout"><section><h2>Dados da confeitaria</h2><div className="setting-row"><span>Nome do negócio</span><strong>Doce da Tina</strong></div><div className="setting-row"><span>Moeda</span><strong>Real brasileiro (BRL)</strong></div><div className="setting-row"><span>Idioma e datas</span><strong>Português · dd/mm/aaaa</strong></div><div className="setting-row"><span>Meta mensal inicial</span><strong>R$ 8.000,00</strong></div></section><section><h2>Segurança e acesso</h2><EmptyState icon={LockKeyhole} title="Login ainda não configurado" description="Esta versão é apenas para revisão visual. Não insira informações pessoais ou sensíveis."/></section></div> : <section className="module-panel"><div className="module-toolbar"><h2>{item.label}</h2><div className="flex gap-2"><Button variant="outline" disabled><Search/>Buscar</Button><Button variant="outline" disabled><SlidersHorizontal/>Filtros</Button></div></div><EmptyState icon={item.icon} title="Nenhum registro por aqui ainda" description="Os dados aparecerão aqui quando esta seção estiver conectada e os primeiros registros forem cadastrados."/><div className="panel-footer">Nenhum dado disponível · Aguardando conexão</div></section>}
 </div>;
}
