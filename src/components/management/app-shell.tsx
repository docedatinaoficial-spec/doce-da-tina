import { useState } from 'react';
import { Link, useRouterState, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { CakeSlice, ChevronDown, Menu, X, Heart, PanelLeftClose } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { navigation } from './navigation';
export function AppShell({children}: {children: React.ReactNode}) {
 const [open, setOpen] = useState(false);
 const pathname = useRouterState({select: s => s.location.pathname});
 const active = navigation.find(n => n.to === pathname) ?? navigation[0];
 const navigate = useNavigate();
 const queryClient = useQueryClient();
 async function signOut() {
  await queryClient.cancelQueries();
  queryClient.clear();
  await supabase.auth.signOut();
  navigate({ to: '/auth', replace: true });
 }
 return <div className="app-shell">{open && <div className="sidebar-backdrop" onClick={() => setOpen(false)} aria-hidden="true"/>}<aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Menu principal"><div className="brand"><div className="brand-mark"><CakeSlice size={26} strokeWidth={1.6}/></div><div><div className="brand-name">Doce da Tina<span className="brand-dot">.</span></div><div className="brand-subtitle">SISTEMA DE GESTÃO</div></div><Button className="mobile-close" variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Fechar menu"><X/></Button></div><div className="nav-caption">PRINCIPAL</div><nav>{navigation.slice(0,9).map(item => <Link key={item.to} to={item.to} onClick={() => setOpen(false)} className={`nav-item ${pathname === item.to ? 'active' : ''}`}><item.icon size={19} strokeWidth={1.7}/><span>{item.label}</span>{pathname === item.to && <span className="nav-active-dot"/>}</Link>)}</nav><div className="sidebar-bottom"><Link to="/configuracoes" onClick={() => setOpen(false)} className={`nav-item ${pathname === '/configuracoes' ? 'active' : ''}`}><PanelLeftClose size={18}/><span>Configurações</span></Link><div className="sidebar-love"><Heart size={13}/> Feito para quem faz com amor</div><div className="account"><div className="avatar">DT</div><div><strong>Doce da Tina</strong><span>Minha confeitaria</span></div><ChevronDown size={15}/></div></div></aside><div className="main-shell"><header className="topbar"><div className="breadcrumb"><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Abrir menu" onClick={() => setOpen(true)}><Menu/></Button><span className="breadcrumb-brand">Minha confeitaria</span><span className="breadcrumb-slash">/</span><strong>{active.label}</strong></div><div className="topbar-right"><span className="preview-indicator"><span/>Versão para revisão</span><div className="avatar small">DT</div><Button variant="ghost" size="sm" onClick={signOut} aria-label="Sair da conta"><LogOut/>Sair</Button></div></header><main>{children}</main><footer className="app-footer"><span>© 2026 Doce da Tina</span><span>Um pouquinho de gestão. Muito amor em cada doce.<Heart size={12}/></span></footer></div></div>;
}
