import { FormEvent, useEffect, useState } from 'react';
import { Pencil, UserCheck, UserPlus, UserX } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { SURFACE } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { FormInput, FormSelect } from '../../components/forms';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';
import { useAuthStore } from '../../store/authStore';
import { Message, EtatMessage, erreur, succes } from './communs';

interface Utilisateur {
  id: string;
  email: string;
  nom: string;
  role: 'admin' | 'manager';
  actif: boolean;
  derniereConnexion: string | null;
}

const ROLES = [
  { value: 'manager', label: 'Manager' },
  { value: 'admin', label: 'Administrateur' },
];

const VIDE = { email: '', nom: '', role: 'manager', motdepasse: '' };

export function Utilisateurs() {
  const moi = useAuthStore((state) => state.user);
  const [liste, setListe] = useState<Utilisateur[]>([]);
  const [message, setMessage] = useState<EtatMessage>(null);
  const [edition, setEdition] = useState<Utilisateur | 'nouveau' | null>(null);
  const [form, setForm] = useState(VIDE);
  const [erreurForm, setErreurForm] = useState<EtatMessage>(null);
  const [enregistrement, setEnregistrement] = useState(false);

  const charger = () => api<Utilisateur[]>('/utilisateurs').then(setListe).catch((e) => setMessage(erreur(e)));

  useEffect(() => {
    charger();
  }, []);

  const ouvrir = (u: Utilisateur | 'nouveau') => {
    setEdition(u);
    setErreurForm(null);
    setForm(u === 'nouveau' ? VIDE : { email: u.email, nom: u.nom, role: u.role, motdepasse: '' });
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    setEnregistrement(true);
    try {
      if (edition === 'nouveau') {
        await api('/utilisateurs', 'POST', form);
      } else if (edition) {
        await api(`/utilisateurs/${edition.id}`, 'PATCH', {
          nom: form.nom,
          role: form.role,
          motdepasse: form.motdepasse || undefined,
        });
      }
      setEdition(null);
      setMessage(succes('Compte enregistré'));
      await charger();
    } catch (err) {
      setErreurForm(erreur(err));
    } finally {
      setEnregistrement(false);
    }
  };

  const basculer = async (u: Utilisateur) => {
    if (u.actif && !window.confirm(`Désactiver le compte de ${u.nom} ?`)) return;
    try {
      await api(`/utilisateurs/${u.id}`, 'PATCH', { actif: !u.actif });
      setMessage(succes(u.actif ? 'Compte désactivé' : 'Compte réactivé'));
      await charger();
    } catch (err) {
      setMessage(erreur(err));
    }
  };

  return (
    <AdminLayout title="Utilisateurs" subtitle={<p>Comptes ayant accès à l'administration</p>}>
      <Card className={SURFACE}>
        <Message message={message} />
        <div className="mb-4 flex justify-end">
          <IconButton variant="primary" label="Nouveau compte" icon={<UserPlus size={18} />} onClick={() => ouvrir('nouveau')} />
        </div>
        <ul className="divide-y divide-gray-100">
          {liste.map((u) => (
            <li key={u.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-gray-900">
                  {u.nom} <Badge variant={u.role === 'admin' ? 'ia' : 'info'}>{u.role === 'admin' ? 'Administrateur' : 'Manager'}</Badge>{' '}
                  {!u.actif && <Badge variant="danger">Désactivé</Badge>}
                </p>
                <p className="break-all text-sm text-gray-500">{u.email}</p>
                <p className="text-xs text-gray-400">
                  {u.derniereConnexion ? `Dernière connexion : ${formatDateTime(u.derniereConnexion)}` : 'Jamais connecté'}
                </p>
              </div>
              <div className="flex gap-2">
                <IconButton label="Modifier" icon={<Pencil size={18} />} onClick={() => ouvrir(u)} />
                {u.id !== moi?.id && (
                  <IconButton label={u.actif ? 'Désactiver' : 'Réactiver'} icon={u.actif ? <UserX size={18} /> : <UserCheck size={18} />} onClick={() => basculer(u)} />
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Modal isOpen={edition !== null} onClose={() => setEdition(null)} title={edition === 'nouveau' ? 'Nouveau compte' : 'Modifier le compte'}>
        <form onSubmit={enregistrer} className="space-y-4">
          <Message message={erreurForm} />
          <FormInput id="u-email" type="email" label="E-mail" value={form.email} disabled={edition !== 'nouveau'} required
            onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <FormInput id="u-nom" label="Nom" value={form.nom} required onChange={(e) => setForm({ ...form, nom: e.target.value })} />
          <FormSelect id="u-role" label="Rôle" value={form.role} options={ROLES} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          <FormInput id="u-mdp" type="password" autoComplete="new-password" minLength={10} required={edition === 'nouveau'}
            label={edition === 'nouveau' ? 'Mot de passe (10 caractères minimum)' : 'Nouveau mot de passe (laisser vide pour conserver)'}
            value={form.motdepasse} onChange={(e) => setForm({ ...form, motdepasse: e.target.value })} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setEdition(null)}>Annuler</Button>
            <Button type="submit" isLoading={enregistrement}>Enregistrer</Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
