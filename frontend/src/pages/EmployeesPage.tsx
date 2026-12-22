import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Modal } from '../components/Ui';

export function EmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    designation: '',
    departmentId: '',
    phone: '',
    roleName: 'EMPLOYEE',
    tempPassword: 'ChangeMe@2026',
  });

  const load = async () => {
    const [e, d] = await Promise.all([api('/employees'), api('/departments')]);
    setEmployees(e);
    setDepartments(d);
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (ev: React.FormEvent) => {
    ev.preventDefault();
    try {
      const res = await api('/employees', { method: 'POST', body: JSON.stringify(form) });
      setOpen(false);
      setMsg(`Created ${res.employeeCode} (${res.fullName}), Drive folder, welcome log, and synced Excel DB.`);
      setForm({ fullName: '', email: '', designation: '', departmentId: '', phone: '', roleName: 'EMPLOYEE', tempPassword: 'ChangeMe@2026' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-sr-blue">
            Module 01 &middot; Organization Directory
          </div>
          <h1 className="text-2xl font-bold text-sr-navy mt-1">Employees ({employees.length})</h1>
        </div>
        <button onClick={() => setOpen(true)} className="btn-primary">
          <UserPlus className="w-4 h-4" />
          Add Employee
        </button>
      </div>

      {msg && (
        <div className="bg-sr-tint text-sr-navy text-xs font-semibold px-4 py-3 rounded-xl flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="text-sr-blue hover:underline">Dismiss</button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-sr-soft text-xs uppercase text-sr-muted">
              <tr>
                <th className="text-left px-6 py-3">Employee</th>
                <th className="text-left px-4 py-3">Designation / Dept</th>
                <th className="text-left px-4 py-3">Role</th>
                <th className="text-left px-4 py-3">Projects / Tasks</th>
                <th className="text-left px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sr-line">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-sr-soft/60">
                  <td className="px-6 py-3.5">
                    <div className="font-semibold text-sr-navy">{e.fullName}</div>
                    <div className="text-xs text-sr-muted font-mono">{e.employeeCode} · {e.email}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="font-medium text-sr-ink">{e.designation}</div>
                    <div className="text-sr-muted">{e.department}</div>
                  </td>
                  <td className="px-4 py-3.5">{e.roles.map((r: string) => <Badge key={r}>{r}</Badge>)}</td>
                  <td className="px-4 py-3.5 text-xs text-sr-muted">
                    {e.projectCount} proj · {e.activeTaskCount} active · {e.completedTaskCount} done
                  </td>
                  <td className="px-4 py-3.5"><Badge status={e.accountStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} title="Add Employee Account" onClose={() => setOpen(false)}>
        <form onSubmit={create} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Full Name</label><input className="input" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div><label className="label">Company Email</label><input type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          </div>
          <div><label className="label">Designation</label><input className="input" required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Department</label>
              <select className="input" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">Select department...</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">System Role</label>
              <select className="input" value={form.roleName} onChange={(e) => setForm({ ...form, roleName: e.target.value })}>
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="PROJECT_MANAGER">PROJECT_MANAGER</option>
                <option value="PROJECT_LEADER">PROJECT_LEADER</option>
                <option value="HR">HR</option>
                <option value="MENTOR">MENTOR</option>
                <option value="CTO">CTO</option>
                <option value="COO">COO</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="label">Temp Password</label><input className="input" value={form.tempPassword} onChange={(e) => setForm({ ...form, tempPassword: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Create Employee</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
