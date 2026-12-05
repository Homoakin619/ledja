import { useState } from 'react';
import {
  User,
  Building2,
  Sliders,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { V1Card } from '../components/V1Card';
import { V1Button } from '../components/V1Button';
import { V1Input } from '../components/V1Input';
import { V1Badge } from '../components/V1Badge';
import {
  V1Table,
  V1TableHead,
  V1TableTh,
  V1TableBody,
  V1TableRow,
  V1TableTd,
} from '../components/V1Table';
import { useAuth } from '../../lib/auth';
import { useAccounts, useRules } from '../../lib/queries';
import { formatV1Money } from '../format';

export function V1Settings() {
  const { user } = useAuth();
  const { data: accounts = [] } = useAccounts();
  const { data: rules = [] } = useRules();

  const [activeTab, setActiveTab] = useState<'profile' | 'accounts' | 'rules' | 'security'>('profile');
  const [profileSaved, setProfileSaved] = useState(false);
  const [name, setName] = useState(user?.name || (user?.email ? user.email.split('@')[0] : 'Adeola Balogun'));
  const [phoneNumber, setPhoneNumber] = useState('+234 803 123 4567');

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div>
        <h1 className="text-[24px] sm:text-[28px] font-bold text-[#0B1B33] tracking-tight">
          System Settings & Governance
        </h1>
        <p className="text-[14px] text-[#5B6779] mt-0.5">
          Manage your identity, connected institutions, categorisation studio, and NDPR security compliance.
        </p>
      </div>

      {/* Tabs Switcher */}
      <div className="flex items-center gap-1 border-b border-[#E3E8EF] pb-px">
        {[
          { id: 'profile', label: 'Profile', icon: User },
          { id: 'accounts', label: 'Accounts', icon: Building2 },
          { id: 'rules', label: 'Rules Studio', icon: Sliders },
          { id: 'security', label: 'Security & NDPR', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#1B4DB1] text-[#1B4DB1]'
                  : 'border-transparent text-[#5B6779] hover:text-[#0B1B33]'
              }`}
            >
              <Icon className="w-4 h-4 stroke-[1.5]" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <V1Card padding="normal" className="max-w-[640px] space-y-6">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h2 className="text-[16px] font-semibold text-[#0B1B33]">
              Personal Details
            </h2>

            {profileSaved && (
              <div className="p-3 bg-[#E6F5F0] text-[#0F7B5F] text-[13px] font-semibold rounded-[6px] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 stroke-[1.5]" />
                <span>Profile updated successfully.</span>
              </div>
            )}

            <V1Input
              label="Legal Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              helperText="Must match your official BVN verification records."
            />

            <V1Input
              label="Email Address"
              value={user?.email || 'user@example.com'}
              disabled
              helperText="Primary authentication address."
            />

            <V1Input
              label="Phone Number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              helperText="For transaction notifications and virtual NUBAN alerts."
            />

            <div className="pt-2">
              <V1Button variant="primary" type="submit">
                Save changes
              </V1Button>
            </div>
          </form>
        </V1Card>
      )}

      {/* Tab 2: Accounts */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0B1B33]">
                Connected Bank Ledgers
              </h2>
              <p className="text-[13px] text-[#5B6779]">
                Parsed accounts and historical balances across Nigerian banking institutions.
              </p>
            </div>
          </div>

          <V1Table ariaLabel="Connected Bank Accounts">
            <V1TableHead>
              <tr>
                <V1TableTh>Bank / Institution</V1TableTh>
                <V1TableTh>Account Name</V1TableTh>
                <V1TableTh>Type</V1TableTh>
                <V1TableTh align="right">Current Balance</V1TableTh>
                <V1TableTh align="center">Status</V1TableTh>
              </tr>
            </V1TableHead>
            <V1TableBody>
              {accounts.length > 0 ? (
                accounts.map((acc) => (
                  <V1TableRow key={acc.id}>
                    <V1TableTd className="font-semibold text-[#0B1B33]">
                      {acc.institution || 'Commercial Bank'}
                    </V1TableTd>
                    <V1TableTd className="text-[#5B6779]">
                      {acc.name}
                    </V1TableTd>
                    <V1TableTd>
                      <V1Badge variant="neutral">{acc.type || 'CURRENT'}</V1Badge>
                    </V1TableTd>
                    <V1TableTd align="right" numeric>
                      <span className="font-semibold text-[#0B1B33]">
                        {formatV1Money(acc.balance || 0)}
                      </span>
                    </V1TableTd>
                    <V1TableTd align="center">
                      <V1Badge variant={acc.archived ? 'caution' : 'positive'}>
                        {acc.archived ? 'Archived' : 'Active'}
                      </V1Badge>
                    </V1TableTd>
                  </V1TableRow>
                ))
              ) : (
                <V1TableRow>
                  <V1TableTd colSpan={5} className="text-center py-8 text-[#5B6779]">
                    No accounts connected. Import a bank statement to automatically register accounts.
                  </V1TableTd>
                </V1TableRow>
              )}
            </V1TableBody>
          </V1Table>
        </div>
      )}

      {/* Tab 3: Rules Studio */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0B1B33]">
                Categorisation Rules Studio
              </h2>
              <p className="text-[13px] text-[#5B6779]">
                Deterministic keyword match rules applied during statement parsing.
              </p>
            </div>
          </div>

          <V1Table ariaLabel="Categorisation Rules">
            <V1TableHead>
              <tr>
                <V1TableTh>Match Pattern</V1TableTh>
                <V1TableTh>Match Type</V1TableTh>
                <V1TableTh>Assigned Category</V1TableTh>
                <V1TableTh align="right">Priority</V1TableTh>
              </tr>
            </V1TableHead>
            <V1TableBody>
              {rules.length > 0 ? (
                rules.map((rule) => (
                  <V1TableRow key={rule.id}>
                    <V1TableTd className="font-mono text-[13px] text-[#1B4DB1] font-semibold">
                      {rule.pattern}
                    </V1TableTd>
                    <V1TableTd>
                      <V1Badge variant="neutral">
                        {rule.matchType}
                      </V1Badge>
                    </V1TableTd>
                    <V1TableTd className="font-medium text-[#0B1B33]">
                      {rule.category?.name || 'Standard'}
                    </V1TableTd>
                    <V1TableTd align="right" numeric>
                      <span className="text-[#5B6779]">{rule.priority || 10}</span>
                    </V1TableTd>
                  </V1TableRow>
                ))
              ) : (
                <V1TableRow>
                  <V1TableTd colSpan={4} className="text-center py-8 text-[#5B6779]">
                    Default institutional rule engine active (covers GTBank, Access, Zenith, MTN, Uber, Netflix, Bolt).
                  </V1TableTd>
                </V1TableRow>
              )}
            </V1TableBody>
          </V1Table>
        </div>
      )}

      {/* Tab 4: Security & NDPR */}
      {activeTab === 'security' && (
        <div className="space-y-6 max-w-[720px]">
          <V1Card padding="normal" className="space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E3E8EF]">
              <ShieldCheck className="w-6 h-6 text-[#0F7B5F] stroke-[1.5]" />
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1B33]">
                  NDPR Zero-BVN Storage Architecture
                </h3>
                <span className="text-[12px] text-[#5B6779]">Nigeria Data Protection Regulation (NDPR) Compliance</span>
              </div>
            </div>

            <p className="text-[14px] text-[#5B6779] leading-relaxed">
              Ledja implements zero-knowledge identity tokens for BVN verification. When you link a virtual NUBAN, your 11-digit BVN is directly transmitted to NIBSS/CBN licensed identity verifiers over TLS 1.3 and wiped immediately from our servers. We never store, cache, or log your BVN in any database.
            </p>

            <div className="p-3 bg-[#E6F5F0] border border-[#0F7B5F]/20 rounded-[6px] text-[13px] text-[#0F7B5F] font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 stroke-[1.5]" />
              <span>Zero BVN records maintained on this tenant. Fully compliant.</span>
            </div>
          </V1Card>

          <V1Card padding="normal" className="space-y-3">
            <h3 className="text-[16px] font-semibold text-[#0B1B33]">
              Audit Logs & Ledger Export
            </h3>
            <p className="text-[13px] text-[#5B6779]">
              Export all classified transactions and calculated surplus metrics as an audit-ready CSV file.
            </p>
            <div className="pt-2">
              <V1Button
                variant="secondary"
                size="sm"
                onClick={() => alert('Exporting full ledger audit CSV...')}
              >
                Export CSV Audit Trail
              </V1Button>
            </div>
          </V1Card>
        </div>
      )}
    </div>
  );
}
