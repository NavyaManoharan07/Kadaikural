import { useState } from "react";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";

const initialProfile = {
  shopName: "Sri Murugan Provisions",
  ownerName: "Murugan",
  mobileNumber: "",
  shopAddress: "",
};

const initialNotifications = {
  paymentReminders: true,
  creditTransactions: true,
  dailySummary: false,
};

function SectionIcon({ kind }) {
  const shared = {
    viewBox: "0 0 24 24",
    className: "h-5 w-5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (kind === "shop") {
    return <svg {...shared}><path d="M3 10h18M5 10V6h14v4M5 10v10h14V10M9 20v-6h6v6" /></svg>;
  }
  if (kind === "language") {
    return <svg {...shared}><path d="M4 5h11M9.5 3v2m4 0c-.8 4.2-4.2 7.6-8.5 9m1-6c1.1 2.5 3.5 4.7 6.5 6M14 20l4-10 4 10m-6.5-3h5" /></svg>;
  }
  if (kind === "voice") {
    return <svg {...shared}><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-4 0h8" /></svg>;
  }
  if (kind === "notifications") {
    return <svg {...shared}><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" /></svg>;
  }
  return <svg {...shared}><circle cx="12" cy="8" r="3.5" /><path d="M5 21c.6-3.5 3-5.5 7-5.5s6.4 2 7 5.5" /></svg>;
}

function SectionHeading({ kind, title, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50 text-primary">
          <SectionIcon kind={kind} />
        </span>
        <h2 className="text-lg font-bold text-ink">{title}</h2>
      </div>
      {action}
    </div>
  );
}

function PreferenceRow({ id, label, description, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}</label>
        <p className="mt-0.5 text-xs leading-5 text-slate-600">{description}</p>
      </div>
      <div className="w-full shrink-0 sm:w-auto">{children}</div>
    </div>
  );
}

function PreferenceSwitch({ id, label, description, checked, onChange }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-4 rounded-xl bg-cream/70 px-4 py-3">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-semibold text-ink">{label}</p>
        <p id={`${id}-description`} className="mt-0.5 text-xs leading-5 text-slate-600">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-description`}
        onClick={() => onChange(!checked)}
        className={`relative flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors focus-visible:outline-primary ${checked ? "border-primary bg-primary" : "border-slate-500 bg-slate-400"}`}
      >
        <span className={`h-6 w-6 rounded-full border border-slate-200 bg-white shadow-sm transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`} />
      </button>
    </div>
  );
}

function SettingsSelect({ id, value, onChange, children, label }) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200 sm:w-64"
    >
      {children}
    </select>
  );
}

function validateProfile(profile) {
  const errors = {};
  if (!profile.shopName.trim()) errors.shopName = "Enter a shop name.";
  if (!profile.ownerName.trim()) errors.ownerName = "Enter an owner name.";
  if (!profile.mobileNumber.trim()) {
    errors.mobileNumber = "Enter a mobile number.";
  } else {
    const phone = profile.mobileNumber.trim();
    const digits = phone.replace(/\D/g, "");
    if (!/^\+?[\d\s()-]+$/.test(phone) || digits.length < 8 || digits.length > 15) {
      errors.mobileNumber = "Enter a valid phone number with 8 to 15 digits.";
    }
  }
  if (!profile.shopAddress.trim()) errors.shopAddress = "Enter a shop address.";
  return errors;
}

function ProfileField({ id, label, value, error, onChange, type = "text", multiline = false }) {
  const shared = "min-h-11 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-800">{label} <span className="text-red-700" aria-hidden="true">*</span></label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={onChange}
          rows={3}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${shared} resize-y leading-6`}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={shared}
        />
      )}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-red-800" role="alert">{error}</p>}
    </div>
  );
}

export default function SettingsPage() {
  const [profile, setProfile] = useState(initialProfile);
  const [profileDraft, setProfileDraft] = useState(initialProfile);
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileErrors, setProfileErrors] = useState({});
  const [message, setMessage] = useState("");
  const [applicationLanguage, setApplicationLanguage] = useState("english");
  const [voiceLanguage, setVoiceLanguage] = useState("tanglish");
  const [voiceOutputLanguage, setVoiceOutputLanguage] = useState("en-IN");
  const [speechRecognitionPreference, setSpeechRecognitionPreference] = useState(true);
  const [voiceResponsesEnabled, setVoiceResponsesEnabled] = useState(true);
  const [notifications, setNotifications] = useState(initialNotifications);

  const recognitionAvailable = typeof window !== "undefined"
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const speechSynthesisAvailable = typeof window !== "undefined"
    && Boolean(window.speechSynthesis);

  const updateProfileDraft = (field, value) => {
    setProfileDraft((current) => ({ ...current, [field]: value }));
    setProfileErrors((current) => ({ ...current, [field]: "" }));
    setMessage("");
  };

  const startProfileEdit = () => {
    setProfileDraft({ ...profile });
    setProfileErrors({});
    setMessage("");
    setProfileEditing(true);
  };

  const cancelProfileEdit = () => {
    setProfileDraft({ ...profile });
    setProfileErrors({});
    setProfileEditing(false);
    setMessage("Profile edits were discarded.");
  };

  const saveProfileDraft = (event) => {
    event.preventDefault();
    const errors = validateProfile(profileDraft);
    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) {
      setMessage("Complete the required profile fields before applying these changes.");
      return;
    }
    setProfile({
      shopName: profileDraft.shopName.trim(),
      ownerName: profileDraft.ownerName.trim(),
      mobileNumber: profileDraft.mobileNumber.trim(),
      shopAddress: profileDraft.shopAddress.trim(),
    });
    setProfileEditing(false);
    setMessage("Profile values were updated for this page session only. Nothing was saved to an account.");
  };

  const updatePreference = (setter, value) => {
    setter(value);
    setMessage("Preference updated for this page session only. No settings were saved.");
  };

  const updateNotification = (key, value) => {
    setNotifications((current) => ({ ...current, [key]: value }));
    setMessage("Notification preference updated for this page session only. Delivery is not connected.");
  };

  return (
    <div className="mx-auto flex min-w-0 w-full max-w-5xl flex-col gap-5 sm:gap-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Settings</h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600">
          Manage your shop profile, language preferences and application settings.
        </p>
      </header>

      <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
        Settings are temporary for this page session and reset after you leave or reload. Backend settings and account actions are not connected.
      </div>
      {message && <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm leading-6 text-green-950" role="status" aria-live="polite">{message}</p>}

      <Card className="p-5 sm:p-6">
        <SectionHeading
          kind="shop"
          title="Shop Profile"
          action={!profileEditing && (
            <Button variant="secondary" onClick={startProfileEdit}>
              <span aria-hidden="true" className="mr-2">✎</span>Edit profile
            </Button>
          )}
        />

        {profileEditing ? (
          <form onSubmit={saveProfileDraft} noValidate className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <ProfileField id="shop-name" label="Shop name" value={profileDraft.shopName} error={profileErrors.shopName} onChange={(event) => updateProfileDraft("shopName", event.target.value)} />
              <ProfileField id="owner-name" label="Owner name" value={profileDraft.ownerName} error={profileErrors.ownerName} onChange={(event) => updateProfileDraft("ownerName", event.target.value)} />
              <ProfileField id="mobile-number" label="Mobile number" type="tel" value={profileDraft.mobileNumber} error={profileErrors.mobileNumber} onChange={(event) => updateProfileDraft("mobileNumber", event.target.value)} />
              <div>
                <ProfileField id="shop-address" label="Shop address" multiline value={profileDraft.shopAddress} error={profileErrors.shopAddress} onChange={(event) => updateProfileDraft("shopAddress", event.target.value)} />
              </div>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={cancelProfileEdit} className="w-full sm:w-auto">Cancel</Button>
              <Button type="submit" className="w-full sm:w-auto">Save changes</Button>
            </div>
          </form>
        ) : (
          <dl className="mt-5 space-y-2">
            <div className="flex flex-col gap-1 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
              <div><dt className="text-sm font-semibold text-ink">Shop name</dt><dd className="text-xs text-slate-600">Registered business name</dd></div>
              <dd className="break-words text-sm font-medium text-ink sm:max-w-[55%] sm:text-right">{profile.shopName || "Not provided"}</dd>
            </div>
            <div className="flex flex-col gap-1 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
              <div><dt className="text-sm font-semibold text-ink">Shop owner</dt><dd className="text-xs text-slate-600">Primary account holder</dd></div>
              <dd className="break-words text-sm font-medium text-ink sm:max-w-[55%] sm:text-right">{profile.ownerName || "Not provided"}</dd>
            </div>
            <div className="flex flex-col gap-1 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
              <div><dt className="text-sm font-semibold text-ink">Mobile number</dt><dd className="text-xs text-slate-600">Contact number for the shop</dd></div>
              <dd className="break-words text-sm font-medium text-ink sm:max-w-[55%] sm:text-right">{profile.mobileNumber || "Not provided"}</dd>
            </div>
            <div className="flex flex-col gap-1 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
              <div><dt className="text-sm font-semibold text-ink">Shop address</dt><dd className="text-xs text-slate-600">Physical shop location</dd></div>
              <dd className="break-words text-sm font-medium text-ink sm:max-w-[55%] sm:text-right">{profile.shopAddress || "Not provided"}</dd>
            </div>
          </dl>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeading kind="language" title="Language Preferences" />
        <div className="mt-5 space-y-2">
          <PreferenceRow id="application-language" label="Application language preference" description="Saved as a future preference; the current interface remains in English.">
            <SettingsSelect id="application-language" label="Application language preference" value={applicationLanguage} onChange={(value) => updatePreference(setApplicationLanguage, value)}>
              <option value="english">English</option>
              <option value="tamil">Tamil</option>
            </SettingsSelect>
          </PreferenceRow>
          <PreferenceRow id="voice-language" label="Voice interaction language" description="Preference for voice input. Tanglish recognition is best-effort and not guaranteed.">
            <SettingsSelect id="voice-language" label="Voice interaction language" value={voiceLanguage} onChange={(value) => updatePreference(setVoiceLanguage, value)}>
              <option value="en-IN">English (India)</option>
              <option value="ta-IN">Tamil (India)</option>
              <option value="tanglish">Tanglish (Tamil + English)</option>
            </SettingsSelect>
          </PreferenceRow>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeading kind="voice" title="Voice Assistant Settings" />
        <div className="mt-5 space-y-2">
          <PreferenceSwitch
            id="speech-recognition-preference"
            label="Speech recognition preference"
            description="Preference only. Speech recognition depends on browser support and microphone permission."
            checked={speechRecognitionPreference}
            onChange={(value) => updatePreference(setSpeechRecognitionPreference, value)}
          />
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-ink">Browser speech recognition support</p>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">Support does not confirm microphone permission or language accuracy.</p>
            </div>
            <Badge tone={recognitionAvailable ? "success" : "neutral"} className="w-fit">
              {recognitionAvailable ? "API available in this browser" : "Not available in this browser"}
            </Badge>
          </div>
          <PreferenceSwitch
            id="voice-responses-enabled"
            label="Enable spoken responses"
            description="Temporary preference only; spoken responses are not connected to the rest of the app."
            checked={voiceResponsesEnabled}
            onChange={(value) => updatePreference(setVoiceResponsesEnabled, value)}
          />
          <PreferenceRow id="voice-output-language" label="Spoken response language" description="Preferred language if spoken responses are added.">
            <SettingsSelect id="voice-output-language" label="Spoken response language" value={voiceOutputLanguage} onChange={(value) => updatePreference(setVoiceOutputLanguage, value)}>
              <option value="en-IN">English (India)</option>
              <option value="ta-IN">Tamil (India)</option>
            </SettingsSelect>
          </PreferenceRow>
          <div className="rounded-lg bg-green-50 px-4 py-3 text-xs leading-5 text-green-950">
            {speechSynthesisAvailable
              ? "Browser speech synthesis is available, but these preferences do not trigger spoken responses."
              : "Browser speech synthesis is not available. These preferences do not enable speech output."}
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeading kind="notifications" title="Notification Preferences" />
        <div className="mt-5 space-y-2">
          <PreferenceSwitch
            id="payment-reminders"
            label="Payment reminders"
            description="Preference for reminders about outstanding payments. Delivery is not connected."
            checked={notifications.paymentReminders}
            onChange={(value) => updateNotification("paymentReminders", value)}
          />
          <PreferenceSwitch
            id="credit-notifications"
            label="Credit transaction notifications"
            description="Preference for alerts when credit transactions are recorded. Delivery is not connected."
            checked={notifications.creditTransactions}
            onChange={(value) => updateNotification("creditTransactions", value)}
          />
          <PreferenceSwitch
            id="daily-summary"
            label="Daily summary notifications"
            description="Preference for a daily account summary. Delivery is not connected."
            checked={notifications.dailySummary}
            onChange={(value) => updateNotification("dailySummary", value)}
          />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeading kind="account" title="Account Settings" />
        <div className="mt-5 space-y-2">
          <div className="flex flex-col gap-3 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-ink">Account information</p>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">Account details are unavailable until authentication is connected.</p>
            </div>
            <Badge className="w-fit">Not connected</Badge>
          </div>
          <div className="flex flex-col gap-3 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-ink">Change password</p>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">Password changes require an authentication service.</p>
            </div>
            <Button variant="ghost" disabled className="w-full cursor-not-allowed opacity-60 sm:w-auto">Unavailable</Button>
          </div>
          <div className="flex flex-col gap-3 rounded-xl bg-cream/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-ink">Sign out</p>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">Sign-out is unavailable because authentication is not implemented.</p>
            </div>
            <Button variant="ghost" disabled className="w-full cursor-not-allowed opacity-60 sm:w-auto">Unavailable</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
