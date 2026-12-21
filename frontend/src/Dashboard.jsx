import React, { useEffect, useState } from "react";
import api from "./api";

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function dayRange(dateValue) {
  const from = new Date(`${dateValue}T00:00:00`);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { from: from.toISOString(), to: to.toISOString() };
}

function localDateTime(dateValue, timeValue) {
  return new Date(`${dateValue}T${timeValue}`).toISOString();
}

function displayDate(value) {
  return new Date(value).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function errorMessage(error) {
  return error.response?.data?.message || error.message || "Request failed. Please try again.";
}

function DashboardLayout({ role, user, tabs, activeTab, onTabChange, children, error, success }) {
  return (
    <section className="dashboard app-dashboard">
      <p className="eyebrow">SECURE WORKSPACE · {role.toUpperCase()}</p>
      <h1>{role[0].toUpperCase() + role.slice(1)} dashboard</h1>
      <div className="welcome">
        <div className="avatar">{user.name?.[0]?.toUpperCase() || "U"}</div>
        <div>
          <h2>Hello, {user.name}</h2>
          <p>{user.email}</p>
        </div>
        <span className="status">Active account</span>
      </div>
      <nav className="dashboard-tabs" aria-label="Dashboard sections">
        {tabs.map((tab) => (
          <button
            type="button"
            key={tab.id}
            className={activeTab === tab.id ? "tab-button active" : "tab-button"}
            aria-pressed={activeTab === tab.id}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      {error && <p className="error" role="alert">{error}</p>}
      {success && <p className="success" role="status">{success}</p>}
      {children}
    </section>
  );
}

function ProfileForm({ user, onSaved }) {
  const [form, setForm] = useState({
    name: user.name || "",
    email: user.email || "",
    specialization: user.specialization || "",
    consultationFee: user.consultationFee ?? 0,
    bio: user.bio || ""
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setForm({
      name: user.name || "",
      email: user.email || "",
      specialization: user.specialization || "",
      consultationFee: user.consultationFee ?? 0,
      bio: user.bio || ""
    });
  }, [user]);

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        name: form.name,
        email: form.email
      };
      if (user.role === "doctor") {
        payload.specialization = form.specialization;
        payload.consultationFee = Number(form.consultationFee);
        payload.bio = form.bio;
      }
      const response = await api.patch("/users/me", payload);
      onSaved(response.data.user);
      setSuccess("Profile updated.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <h2>Personal profile</h2>
      <p className="muted">Your phone number is used for OTP sign-in and cannot be changed here.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {success && <p className="success" role="status">{success}</p>}
      <form className="form-grid" onSubmit={submit}>
        <label>Full name<input name="name" value={form.name} onChange={update} required maxLength={100} /></label>
        <label>Email<input name="email" type="email" value={form.email} onChange={update} required /></label>
        <label>Phone<input value={user.phone || ""} readOnly /></label>
        {user.role === "doctor" && (
          <>
            <label>Specialization<input name="specialization" value={form.specialization} onChange={update} maxLength={100} /></label>
            <label>Consultation fee<input name="consultationFee" type="number" min="0" step="0.01" value={form.consultationFee} onChange={update} required /></label>
            <label className="full-width">About you<textarea name="bio" value={form.bio} onChange={update} maxLength={1000} rows={4} /></label>
          </>
        )}
        <button type="submit" disabled={busy}>{busy ? "Saving..." : "Save profile"}</button>
      </form>
    </section>
  );
}

function AppointmentCard({ appointment, role, onStatusChange, onReschedule }) {
  const doctor = appointment.doctor || {};
  const patient = appointment.patient || {};
  const canCancel = ["requested", "confirmed"].includes(appointment.status);
  return (
    <article className="appointment-card">
      <div className="appointment-heading">
        <div>
          <h3>{role === "doctor" ? patient.name : doctor.name || "Doctor"}</h3>
          <p>{role === "doctor" ? patient.email : doctor.specialization || "General practice"}</p>
        </div>
        <span className={`appointment-status status-${appointment.status}`}>{appointment.status}</span>
      </div>
      <p><b>{displayDate(appointment.startAt)}</b> · {doctor.consultationFee != null ? `Consultation fee: ${doctor.consultationFee}` : "Appointment"}</p>
      {role === "doctor" && patient.phone && <p>Patient phone: {patient.phone}</p>}
      {appointment.reason && <p className="muted">Reason: {appointment.reason}</p>}
      <div className="inline-actions">
        {role === "patient" && canCancel && (
          <button type="button" className="secondary" onClick={() => onStatusChange(appointment, "cancelled")}>Cancel appointment</button>
        )}
        {role === "doctor" && appointment.status === "requested" && (
          <>
            <button type="button" onClick={() => onStatusChange(appointment, "confirmed")}>Accept request</button>
            <button type="button" className="secondary" onClick={() => onStatusChange(appointment, "rejected")}>Reject</button>
          </>
        )}
        {role === "doctor" && appointment.status === "confirmed" && (
          <>
            <button type="button" onClick={() => onStatusChange(appointment, "completed")}>Mark completed</button>
            <button type="button" className="secondary" onClick={() => onStatusChange(appointment, "cancelled")}>Cancel</button>
          </>
        )}
        {role === "receptionist" && appointment.status === "requested" && (
          <button type="button" onClick={() => onStatusChange(appointment, "confirmed")}>Confirm</button>
        )}
        {role === "receptionist" && canCancel && (
          <>
            <button type="button" className="secondary" onClick={() => onReschedule(appointment)}>Reschedule</button>
            <button type="button" className="secondary" onClick={() => onStatusChange(appointment, "cancelled")}>Cancel</button>
          </>
        )}
      </div>
    </article>
  );
}

function AppointmentList({ appointments, role, onStatusChange, onReschedule, emptyMessage }) {
  if (!appointments.length) return <p className="empty-state">{emptyMessage}</p>;
  return (
    <div className="appointment-list">
      {appointments.map((appointment) => (
        <AppointmentCard
          key={appointment._id}
          appointment={appointment}
          role={role}
          onStatusChange={onStatusChange}
          onReschedule={onReschedule}
        />
      ))}
    </div>
  );
}

function PatientDashboard({ user, onUserUpdated }) {
  const [tab, setTab] = useState("appointments");
  const [appointments, setAppointments] = useState([]);
  const [appointmentView, setAppointmentView] = useState("all");
  const [doctors, setDoctors] = useState([]);
  const [doctorQuery, setDoctorQuery] = useState("");
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [appointmentDate, setAppointmentDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refreshAppointments = async () => {
    const response = await api.get("/appointments");
    setAppointments(response.data.appointments);
  };
  useEffect(() => {
    setLoading(true);
    refreshAppointments()
      .catch((requestError) => setError(errorMessage(requestError)))
      .finally(() => setLoading(false));
  }, []);

  const searchDoctors = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const response = await api.get("/doctors", { params: { q: doctorQuery } });
      setDoctors(response.data.doctors);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const chooseDoctor = async (doctor) => {
    setSelectedDoctor(doctor);
    setSlots([]);
    setSelectedSlot("");
    setError("");
    try {
      const range = dayRange(appointmentDate);
      const response = await api.get(`/doctors/${doctor.id}/availability`, { params: range });
      setSlots(response.data.slots);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const loadSlotsForDate = async (date) => {
    if (!selectedDoctor) return;
    setSelectedSlot("");
    setError("");
    try {
      const response = await api.get(`/doctors/${selectedDoctor.id}/availability`, { params: dayRange(date) });
      setSlots(response.data.slots);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const cancelAppointment = async (appointment, status) => {
    setError("");
    setSuccess("");
    try {
      await api.patch(`/appointments/${appointment._id}/status`, { status });
      await refreshAppointments();
      setSuccess("Appointment cancelled.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const bookAppointment = async (event) => {
    event.preventDefault();
    if (!selectedDoctor || !selectedSlot) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.post("/appointments", {
        doctorId: selectedDoctor.id,
        startAt: selectedSlot,
        reason
      });
      await refreshAppointments();
      setSelectedSlot("");
      setSuccess("Appointment requested. You can track its status below.");
      setTab("appointments");
    } catch (requestError) {
      setError(errorMessage(requestError));
      await loadSlotsForDate(appointmentDate);
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: "appointments", label: "My appointments" },
    { id: "doctors", label: "Find a doctor" },
    { id: "profile", label: "My profile" }
  ];
  const visibleAppointments = appointments.filter((appointment) => {
    const isFuture = new Date(appointment.startAt) > new Date();
    const isActive = ["requested", "confirmed"].includes(appointment.status);
    if (appointmentView === "upcoming") return isFuture && isActive;
    if (appointmentView === "previous") return !isFuture || !isActive;
    return true;
  });

  return (
    <DashboardLayout role="patient" user={user} tabs={tabs} activeTab={tab} onTabChange={setTab} error={error} success={success}>
      {tab === "appointments" && (
        <section className="panel">
          <div className="section-heading">
            <div><h2>Appointment history</h2><p className="muted">Requests, upcoming visits and previous appointments.</p></div>
            <button type="button" onClick={() => setTab("doctors")}>Book appointment</button>
          </div>
          <label className="appointment-filter">Show appointments
            <select value={appointmentView} onChange={(event) => setAppointmentView(event.target.value)}>
              <option value="all">All</option>
              <option value="upcoming">Upcoming</option>
              <option value="previous">Previous and cancelled</option>
            </select>
          </label>
          {loading ? <p className="center">Loading appointments...</p> : (
            <AppointmentList appointments={visibleAppointments} role="patient" onStatusChange={cancelAppointment} emptyMessage="No appointments in this view." />
          )}
        </section>
      )}
      {tab === "doctors" && (
        <section className="panel">
          <h2>Find a doctor</h2>
          <form className="search-form" onSubmit={searchDoctors}>
            <label>Doctor name or specialization<input value={doctorQuery} onChange={(event) => setDoctorQuery(event.target.value)} placeholder="e.g. cardiology" /></label>
            <button type="submit">Search</button>
          </form>
          <div className="doctor-grid">
            {doctors.map((doctor) => (
              <article className="doctor-card" key={doctor.id}>
                <h3>{doctor.name}</h3>
                <p>{doctor.specialization || "Specialization not added"}</p>
                <p className="muted">{doctor.bio || "Profile details coming soon."}</p>
                <strong>Fee: {doctor.consultationFee}</strong>
                <button type="button" onClick={() => chooseDoctor(doctor)}>View available times</button>
              </article>
            ))}
          </div>
          {selectedDoctor && (
            <form className="booking-form" onSubmit={bookAppointment}>
              <h3>Book with {selectedDoctor.name}</h3>
              <label>Appointment date<input type="date" min={today()} value={appointmentDate} onChange={(event) => {
                setAppointmentDate(event.target.value);
                loadSlotsForDate(event.target.value);
              }} required /></label>
              <div className="slot-grid">
                {slots.filter((slot) => slot.available).map((slot) => (
                  <button type="button" key={slot.startAt} className={selectedSlot === slot.startAt ? "slot-button selected" : "slot-button"} onClick={() => setSelectedSlot(slot.startAt)}>
                    {new Date(slot.startAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </button>
                ))}
                {!slots.some((slot) => slot.available) && <p className="muted">No available times for this date.</p>}
              </div>
              <label>Reason for visit<textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} placeholder="Optional" /></label>
              <button type="submit" disabled={busy || !selectedSlot}>{busy ? "Booking..." : "Request appointment"}</button>
            </form>
          )}
        </section>
      )}
      {tab === "profile" && <ProfileForm user={user} onSaved={onUserUpdated} />}
    </DashboardLayout>
  );
}

function DoctorDashboard({ user, onUserUpdated }) {
  const [tab, setTab] = useState("appointments");
  const [appointments, setAppointments] = useState([]);
  const [slots, setSlots] = useState(user.availability || []);
  const [slotDate, setSlotDate] = useState(today());
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("09:30");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refreshAppointments = async () => {
    const response = await api.get("/appointments");
    setAppointments(response.data.appointments);
  };
  useEffect(() => {
    setLoading(true);
    refreshAppointments()
      .catch((requestError) => setError(errorMessage(requestError)))
      .finally(() => setLoading(false));
  }, []);

  const changeStatus = async (appointment, status) => {
    setError("");
    setSuccess("");
    try {
      await api.patch(`/appointments/${appointment._id}/status`, { status });
      await refreshAppointments();
      setSuccess(`Appointment ${status}.`);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const addAvailability = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const currentSlots = slots.filter((slot) => new Date(slot.startAt) > new Date());
      const nextSlots = [...currentSlots, {
        startAt: localDateTime(slotDate, slotStart),
        endAt: localDateTime(slotDate, slotEnd)
      }];
      const response = await api.patch("/users/me/availability", { slots: nextSlots });
      setSlots(response.data.slots);
      setSuccess("Availability saved.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const removeSlot = async (slotToRemove) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const nextSlots = slots.filter((slot) => slot.startAt !== slotToRemove.startAt);
      const response = await api.patch("/users/me/availability", { slots: nextSlots });
      setSlots(response.data.slots);
      setSuccess("Availability updated.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: "appointments", label: "Appointments" },
    { id: "availability", label: "My availability" },
    { id: "profile", label: "My profile" }
  ];

  return (
    <DashboardLayout role="doctor" user={user} tabs={tabs} activeTab={tab} onTabChange={setTab} error={error} success={success}>
      {tab === "appointments" && (
        <section className="panel">
          <h2>Patient appointments</h2>
          <p className="muted">Review requests, patient details and your appointment history.</p>
          {loading ? <p className="center">Loading appointments...</p> : (
            <AppointmentList appointments={appointments} role="doctor" onStatusChange={changeStatus} emptyMessage="No appointment requests yet." />
          )}
        </section>
      )}
      {tab === "availability" && (
        <section className="panel">
          <h2>Working days and time slots</h2>
          <p className="muted">Add individual future appointment times that patients and reception can book.</p>
          <form className="form-grid" onSubmit={addAvailability}>
            <label>Date<input type="date" min={today()} value={slotDate} onChange={(event) => setSlotDate(event.target.value)} required /></label>
            <label>Starts<input type="time" value={slotStart} onChange={(event) => setSlotStart(event.target.value)} required /></label>
            <label>Ends<input type="time" value={slotEnd} onChange={(event) => setSlotEnd(event.target.value)} required /></label>
            <button type="submit" disabled={busy}>{busy ? "Saving..." : "Add time slot"}</button>
          </form>
          <div className="slot-list">
            {slots.filter((slot) => new Date(slot.startAt) > new Date()).map((slot) => (
              <div className="slot-row" key={slot.startAt}>
                <span>{displayDate(slot.startAt)} – {new Date(slot.endAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                <button type="button" className="secondary small" disabled={busy} onClick={() => removeSlot(slot)}>Remove</button>
              </div>
            ))}
            {!slots.some((slot) => new Date(slot.startAt) > new Date()) && <p className="empty-state">No future availability added.</p>}
          </div>
        </section>
      )}
      {tab === "profile" && <ProfileForm user={user} onSaved={onUserUpdated} />}
    </DashboardLayout>
  );
}

function ReceptionistDashboard({ user, onUserUpdated }) {
  const [tab, setTab] = useState("schedule");
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [patientQuery, setPatientQuery] = useState("");
  const [doctorQuery, setDoctorQuery] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [scheduleDate, setScheduleDate] = useState(today());
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [slots, setSlots] = useState([]);
  const [reason, setReason] = useState("");
  const [newPatient, setNewPatient] = useState({ name: "", email: "", phone: "" });
  const [rescheduling, setRescheduling] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(today());
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleSlot, setRescheduleSlot] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refreshAppointments = async (filters = {}) => {
    const response = await api.get("/appointments", { params: filters });
    setAppointments(response.data.appointments);
  };
  useEffect(() => {
    setLoading(true);
    refreshAppointments()
      .catch((requestError) => setError(errorMessage(requestError)))
      .finally(() => setLoading(false));
  }, []);

  const findPatients = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const response = await api.get("/users/patients", { params: { q: patientQuery } });
      setPatients(response.data.patients);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const registerPatient = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await api.post("/users/patients", newPatient);
      setSelectedPatient(response.data.patient);
      setNewPatient({ name: "", email: "", phone: "" });
      setSuccess("Patient registered and selected for booking.");
      setTab("booking");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const searchDoctors = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const response = await api.get("/doctors", { params: { q: doctorQuery } });
      setDoctors(response.data.doctors);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const loadBookingSlots = async (doctor, date) => {
    setSelectedDoctor(doctor);
    setSelectedSlot("");
    setError("");
    try {
      const response = await api.get(`/doctors/${doctor.id}/availability`, { params: dayRange(date) });
      setSlots(response.data.slots);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const loadRescheduleSlots = async (appointment, date) => {
    setRescheduling(appointment);
    setRescheduleSlot("");
    setError("");
    try {
      const doctorId = appointment.doctor._id;
      const response = await api.get(`/doctors/${doctorId}/availability`, { params: dayRange(date) });
      setRescheduleSlots(response.data.slots.filter((slot) => slot.available));
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const changeStatus = async (appointment, status) => {
    setError("");
    setSuccess("");
    try {
      await api.patch(`/appointments/${appointment._id}/status`, { status });
      await refreshAppointments();
      setSuccess(`Appointment ${status}.`);
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  };

  const bookAppointment = async (event) => {
    event.preventDefault();
    if (!selectedPatient || !selectedDoctor || !selectedSlot) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.post("/appointments", {
        patientId: selectedPatient.id,
        doctorId: selectedDoctor.id,
        startAt: selectedSlot,
        reason
      });
      await refreshAppointments();
      setSuccess("Appointment booked and confirmed.");
      setSelectedSlot("");
      setReason("");
      setTab("schedule");
    } catch (requestError) {
      setError(errorMessage(requestError));
      if (selectedDoctor) await loadBookingSlots(selectedDoctor, scheduleDate);
    } finally {
      setBusy(false);
    }
  };

  const submitReschedule = async (event) => {
    event.preventDefault();
    if (!rescheduling || !rescheduleSlot) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.patch(`/appointments/${rescheduling._id}/reschedule`, { startAt: rescheduleSlot });
      await refreshAppointments();
      setRescheduling(null);
      setSuccess("Appointment rescheduled.");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const filterAppointments = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const filters = { q: search, status: statusFilter };
      if (scheduleDate) Object.assign(filters, dayRange(scheduleDate));
      await refreshAppointments(filters);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: "schedule", label: "Daily schedule" },
    { id: "booking", label: "Book appointment" },
    { id: "patients", label: "Register patient" },
    { id: "profile", label: "My profile" }
  ];

  return (
    <DashboardLayout role="receptionist" user={user} tabs={tabs} activeTab={tab} onTabChange={setTab} error={error} success={success}>
      {tab === "schedule" && (
        <section className="panel">
          <h2>Appointment schedule</h2>
          <form className="search-form filters" onSubmit={filterAppointments}>
            <label>Date<input type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} /></label>
            <label>Patient or doctor<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, or specialty" /></label>
            <label>Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {["requested", "confirmed", "rejected", "completed", "cancelled"].map((status) => <option key={status} value={status}>{status}</option>)}
            </select></label>
            <button type="submit">Filter</button>
          </form>
          {loading ? <p className="center">Loading schedule...</p> : (
            <AppointmentList appointments={appointments} role="receptionist" onStatusChange={changeStatus} onReschedule={(appointment) => {
              setRescheduleDate(today());
              loadRescheduleSlots(appointment, today());
            }} emptyMessage="No appointments match these filters." />
          )}
          {rescheduling && (
            <form className="booking-form" onSubmit={submitReschedule}>
              <h3>Reschedule {rescheduling.patient.name}</h3>
              <label>New date<input type="date" min={today()} value={rescheduleDate} onChange={(event) => {
                setRescheduleDate(event.target.value);
                loadRescheduleSlots(rescheduling, event.target.value);
              }} required /></label>
              <label>Available time<select value={rescheduleSlot} onChange={(event) => setRescheduleSlot(event.target.value)} required>
                <option value="">Choose a slot</option>
                {rescheduleSlots.map((slot) => <option key={slot.startAt} value={slot.startAt}>{displayDate(slot.startAt)}</option>)}
              </select></label>
              <div className="inline-actions">
                <button type="submit" disabled={busy || !rescheduleSlot}>{busy ? "Saving..." : "Save new time"}</button>
                <button type="button" className="secondary" onClick={() => setRescheduling(null)}>Close</button>
              </div>
            </form>
          )}
        </section>
      )}
      {tab === "booking" && (
        <section className="panel">
          <h2>Book for a patient</h2>
          <form className="search-form" onSubmit={findPatients}>
            <label>Find existing patient<input value={patientQuery} onChange={(event) => setPatientQuery(event.target.value)} minLength={2} placeholder="Name, email, or phone" /></label>
            <button type="submit">Search patients</button>
          </form>
          <div className="patient-results">
            {patients.map((patient) => (
              <button type="button" className={selectedPatient?.id === patient.id ? "patient-option selected" : "patient-option"} key={patient.id} onClick={() => setSelectedPatient(patient)}>
                {patient.name} <span>{patient.phone}</span>
              </button>
            ))}
          </div>
          {selectedPatient && <p className="selected-note">Selected patient: <b>{selectedPatient.name}</b></p>}
          <form className="search-form" onSubmit={searchDoctors}>
            <label>Find a doctor<input value={doctorQuery} onChange={(event) => setDoctorQuery(event.target.value)} placeholder="Name or specialization" /></label>
            <button type="submit">Search doctors</button>
          </form>
          <div className="doctor-grid">
            {doctors.map((doctor) => (
              <article className="doctor-card" key={doctor.id}>
                <h3>{doctor.name}</h3><p>{doctor.specialization || "General practice"} · Fee {doctor.consultationFee}</p>
                <button type="button" onClick={() => loadBookingSlots(doctor, scheduleDate)}>Choose doctor</button>
              </article>
            ))}
          </div>
          {selectedDoctor && (
            <form className="booking-form" onSubmit={bookAppointment}>
              <h3>Available times with {selectedDoctor.name}</h3>
              <label>Date<input type="date" min={today()} value={scheduleDate} onChange={(event) => {
                setScheduleDate(event.target.value);
                loadBookingSlots(selectedDoctor, event.target.value);
              }} required /></label>
              <div className="slot-grid">
                {slots.filter((slot) => slot.available).map((slot) => (
                  <button type="button" key={slot.startAt} className={selectedSlot === slot.startAt ? "slot-button selected" : "slot-button"} onClick={() => setSelectedSlot(slot.startAt)}>
                    {new Date(slot.startAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </button>
                ))}
                {!slots.some((slot) => slot.available) && <p className="muted">No available times for this date.</p>}
              </div>
              <label>Reason for visit<textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} /></label>
              <button type="submit" disabled={busy || !selectedPatient || !selectedSlot}>{busy ? "Booking..." : "Book and confirm"}</button>
            </form>
          )}
        </section>
      )}
      {tab === "patients" && (
        <section className="panel">
          <h2>Register a patient</h2>
          <p className="muted">New patients can sign in later using their registered phone number and OTP.</p>
          <form className="form-grid" onSubmit={registerPatient}>
            <label>Full name<input value={newPatient.name} onChange={(event) => setNewPatient({ ...newPatient, name: event.target.value })} required maxLength={100} /></label>
            <label>Email<input type="email" value={newPatient.email} onChange={(event) => setNewPatient({ ...newPatient, email: event.target.value })} required /></label>
            <label>Phone<input type="tel" value={newPatient.phone} onChange={(event) => setNewPatient({ ...newPatient, phone: event.target.value })} required /></label>
            <button type="submit" disabled={busy}>{busy ? "Registering..." : "Register patient"}</button>
          </form>
        </section>
      )}
      {tab === "profile" && <ProfileForm user={user} onSaved={onUserUpdated} />}
    </DashboardLayout>
  );
}

export default function Dashboard({ role, user, onUserUpdated }) {
  if (role === "patient") return <PatientDashboard user={user} onUserUpdated={onUserUpdated} />;
  if (role === "doctor") return <DoctorDashboard user={user} onUserUpdated={onUserUpdated} />;
  if (role === "receptionist") return <ReceptionistDashboard user={user} onUserUpdated={onUserUpdated} />;
  return null;
}
