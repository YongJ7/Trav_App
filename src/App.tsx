import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { BalanceSummary, ExpenseCategory, ExpenseItem, Participant, Trip, VisitPlace } from "./types";

type ActiveTab = "setup" | "log";

interface AppStorage {
  trip: any;
}

const normalizeTrip = (rawTrip: any): Trip => {
  if (!rawTrip || typeof rawTrip !== "object") {
    return defaultTrip;
  }

  const normalizeParticipant = (item: any): Participant | null => {
    if (!item) return null;
    if (typeof item === "string") {
      return {
        id: item,
        name:
          rawTrip.participantNames?.[item] ??
          (item === "you" ? "나" : item === "partner" ? "여자친구" : item),
      };
    }
    if (typeof item === "object" && typeof item.id === "string") {
      return {
        id: item.id,
        name:
          typeof item.name === "string"
            ? item.name
            : rawTrip.participantNames?.[item.id] ??
            (item.id === "you" ? "나" : item.id === "partner" ? "여자친구" : item.id),
      };
    }
    return null;
  };

  const participants = Array.isArray(rawTrip.participants)
    ? rawTrip.participants
      .map(normalizeParticipant)
      .filter((item): item is Participant => item !== null)
    : Array.isArray(rawTrip.visitors)
      ? rawTrip.visitors
        .map(normalizeParticipant)
        .filter((item): item is Participant => item !== null)
      : defaultTrip.participants;

  return {
    id: typeof rawTrip.id === "string" ? rawTrip.id : defaultTrip.id,
    title: typeof rawTrip.title === "string" ? rawTrip.title : defaultTrip.title,
    startDate: typeof rawTrip.startDate === "string" ? rawTrip.startDate : defaultTrip.startDate,
    endDate: typeof rawTrip.endDate === "string" ? rawTrip.endDate : defaultTrip.endDate,
    participants,
    visitPlaces: Array.isArray(rawTrip.visitPlaces) ? rawTrip.visitPlaces : [],
    expenses: Array.isArray(rawTrip.expenses) ? rawTrip.expenses : [],
  };
};

const defaultTrip: Trip = {
  id: "trip-1",
  title: "여행을 시작하세요",
  startDate: "2026-05-16",
  endDate: "2026-05-19",
  participants: [
    { id: "you", name: "나" },
    { id: "partner", name: "여자친구" },
  ],
  visitPlaces: [],
  expenses: [],
};

const categoryLabels: Record<ExpenseCategory, string> = {
  food: "식비",
  transport: "교통",
  accommodation: "숙소",
  ticket: "입장권",
  shopping: "쇼핑",
  other: "기타",
};

function summarizeBalance(expenses: ExpenseItem[], participantCount: number): BalanceSummary {
  const summary: BalanceSummary = {
    total: 0,
    commonTotal: 0,
    personalTotal: {},
    settlement: {},
  };

  expenses.forEach((expense) => {
    summary.total += expense.amount;
    summary.personalTotal[expense.payer] = (summary.personalTotal[expense.payer] || 0) + expense.amount;
    if (expense.splitCommon) {
      summary.commonTotal += expense.amount;
    }
  });

  const sharePerPerson = participantCount > 0 ? summary.commonTotal / participantCount : 0;

  Object.keys(summary.personalTotal).forEach((participantId) => {
    summary.settlement[participantId] = summary.personalTotal[participantId] - sharePerPerson;
  });

  return summary;
}

interface PlaceFormState {
  name: string;
  localName: string;
  mapUrl: string;
  visitDate: string;
  note: string;
}

interface ExpenseFormState {
  category: ExpenseCategory;
  title: string;
  amount: string;
  payer: string;
  splitCommon: boolean;
  date: string;
  note: string;
}

function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("setup");
  const [newParticipantName, setNewParticipantName] = useState("");

  const [trip, setTrip] = useState<Trip>(() => {
    if (typeof window === "undefined") return defaultTrip;
    try {
      const raw = localStorage.getItem("travel-shared-app");
      if (!raw) return defaultTrip;
      const parsed = JSON.parse(raw) as AppStorage;
      return normalizeTrip(parsed.trip ?? parsed);
    } catch {
      return defaultTrip;
    }
  });
  const [serverAvailable, setServerAvailable] = useState(false);
  const [sharedLoaded, setSharedLoaded] = useState(false);
  const tripRef = useRef<Trip>(trip);
  const saveTimerRef = useRef<number>();

  const [placeForm, setPlaceForm] = useState<PlaceFormState>({
    name: "",
    localName: "",
    mapUrl: "",
    visitDate: "",
    note: "",
  });

  const [expenseForm, setExpenseForm] = useState<ExpenseFormState>({
    category: "food",
    title: "",
    amount: "",
    payer: defaultTrip.participants[0].id,
    splitCommon: true,
    date: "",
    note: "",
  });

  const participants = trip.participants ?? [];
  const expenses = trip.expenses ?? [];
  const visitPlaces = trip.visitPlaces ?? [];

  useEffect(() => {
    tripRef.current = trip;
    try {
      const participants = trip.participants ?? [];
      if (participants.length > 0 && !participants.some((p) => p.id === expenseForm.payer)) {
        setExpenseForm((prev) => ({ ...prev, payer: participants[0].id }));
      }
      localStorage.setItem("travel-shared-app", JSON.stringify({ trip }));
    } catch {
      // localStorage가 없거나 쓰기 실패 시 무시
    }
  }, [trip, expenseForm.payer]);

  useEffect(() => {
    const loadSharedTrip = async () => {
      try {
        const response = await fetch("/api/shared-trip");
        if (!response.ok) throw new Error("Server unavailable");
        const data = (await response.json()) as { trip: Trip };
        if (data?.trip) {
          setTrip(normalizeTrip(data.trip));
        }
        setServerAvailable(true);
      } catch {
        setServerAvailable(false);
      } finally {
        setSharedLoaded(true);
      }
    };
    loadSharedTrip();
  }, []);

  useEffect(() => {
    if (!sharedLoaded || !serverAvailable) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        await fetch("/api/shared-trip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trip }),
        });
      } catch {
        setServerAvailable(false);
      }
    }, 400);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [trip, sharedLoaded, serverAvailable]);

  useEffect(() => {
    if (!sharedLoaded || !serverAvailable) return;
    const interval = window.setInterval(async () => {
      try {
        const response = await fetch("/api/shared-trip");
        if (!response.ok) throw new Error("Server unavailable");
        const data = (await response.json()) as { trip: Trip };
        if (data?.trip) {
          const normalized = normalizeTrip(data.trip);
          if (JSON.stringify(normalized) !== JSON.stringify(tripRef.current)) {
            setTrip(normalized);
          }
        }
      } catch {
        setServerAvailable(false);
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [sharedLoaded, serverAvailable]);

  const balance = useMemo(
    () => summarizeBalance(expenses, participants.length),
    [expenses, participants.length]
  );

  const expenseByCategory = useMemo(() => {
    return expenses.reduce((acc, expense) => {
      acc[expense.category] = (acc[expense.category] || 0) + expense.amount;
      return acc;
    }, {} as Record<ExpenseCategory, number>);
  }, [trip.expenses]);

  const sharePerPerson = participants.length > 0 ? Math.round(balance.commonTotal / participants.length) : 0;

  const updateTripField = (field: "title" | "startDate" | "endDate", value: string) => {
    setTrip((prev) => ({ ...prev, [field]: value }));
  };

  const updateParticipantName = (id: string, name: string) => {
    setTrip((prev) => ({
      ...prev,
      participants: (prev.participants ?? []).map((participant) =>
        participant.id === id ? { ...participant, name } : participant
      ),
    }));
  };

  const addParticipant = () => {
    const name = newParticipantName.trim();
    if (!name || participants.length >= 8) return;
    const id = `participant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTrip((prev) => ({
      ...prev,
      participants: [...(prev.participants ?? []), { id, name }],
    }));
    setNewParticipantName("");
  };

  const removeParticipant = (id: string) => {
    if (participants.length <= 1) return;
    setTrip((prev) => ({
      ...prev,
      participants: (prev.participants ?? []).filter((participant) => participant.id !== id),
      expenses: (prev.expenses ?? []).filter((expense) => expense.payer !== id),
    }));
  };

  const addPlace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!placeForm.name || !placeForm.visitDate) return;

    const newPlace: VisitPlace = {
      id: `place-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: placeForm.name,
      localName: placeForm.localName || undefined,
      mapUrl: placeForm.mapUrl || undefined,
      visitDate: placeForm.visitDate,
      note: placeForm.note || undefined,
    };

    setTrip((prev) => ({ ...prev, visitPlaces: [...prev.visitPlaces, newPlace] }));
    setPlaceForm({ name: "", localName: "", mapUrl: "", visitDate: "", note: "" });
  };

  const addExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!expenseForm.title || !expenseForm.date || !expenseForm.amount) return;

    const amount = Number(expenseForm.amount.replace(/,/g, ""));
    if (Number.isNaN(amount) || amount <= 0) return;

    const newExpense: ExpenseItem = {
      id: `expense-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: expenseForm.category,
      title: expenseForm.title,
      amount,
      payer: expenseForm.payer,
      splitCommon: expenseForm.splitCommon,
      date: expenseForm.date,
      note: expenseForm.note || undefined,
    };

    setTrip((prev) => ({ ...prev, expenses: [...prev.expenses, newExpense] }));
    setExpenseForm({
      category: "food",
      title: "",
      amount: "",
      payer: participants[0]?.id ?? "",
      splitCommon: true,
      date: "",
      note: "",
    });
  };

  const getParticipantName = (id: string) => {
    return participants.find((participant) => participant.id === id)?.name ?? "알 수 없음";
  };

  const settlementSummary = participants
    .map((participant) => {
      const value = balance.settlement[participant.id] ?? 0;
      if (value > 0) return `${participant.name} +${value.toLocaleString()}원`;
      if (value < 0) return `${participant.name} -${Math.abs(value).toLocaleString()}원`;
      return `${participant.name} 0원`;
    })
    .join(" · ");

  return (
    <div className="app-shell">
      <header className="hero-card">
        <div>
          <p className="trip-title">🇰🇷 {trip.title}</p>
          <p className="trip-meta">기간 {trip.startDate} - {trip.endDate}</p>
          <p className="trip-meta">
            여행자: {participants.map((participant) => participant.name).join(" · ")}
          </p>
          <div className="hero-stats">
            <span className="stat-pill">참여자 {participants.length}명</span>
            <span className="stat-pill">방문 장소 {visitPlaces.length}개</span>
            <span className="stat-pill">지출 항목 {expenses.length}개</span>
          </div>
        </div>
        <nav className="tab-nav">
          <button
            type="button"
            className={`tab-button ${activeTab === "setup" ? "active" : ""}`}
            onClick={() => setActiveTab("setup")}
          >
            여행 시작하기
          </button>
          <button
            type="button"
            className={`tab-button ${activeTab === "log" ? "active" : ""}`}
            onClick={() => setActiveTab("log")}
          >
            기록하기
          </button>
        </nav>
      </header>

      {activeTab === "setup" ? (
        <section className="panel">
          <h2>여행 정보 설정</h2>
          <p className="panel-description">여행 제목, 기간, 그리고 최대 8명의 함께하는 사람을 설정하세요.</p>
          <form className="form-card" onSubmit={(event) => { event.preventDefault(); setActiveTab("log"); }}>
            <div className="form-row">
              <label>여행 제목</label>
              <input
                value={trip.title}
                onChange={(event) => updateTripField("title", event.target.value)}
                placeholder="예: 중국 - 상하이 여행"
                required
              />
            </div>
            <div className="form-grid">
              <div className="form-row">
                <label>시작일</label>
                <input
                  type="date"
                  value={trip.startDate}
                  onChange={(event) => updateTripField("startDate", event.target.value)}
                  required
                />
              </div>
              <div className="form-row">
                <label>종료일</label>
                <input
                  type="date"
                  value={trip.endDate}
                  onChange={(event) => updateTripField("endDate", event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-row">
              <label>참여자 추가</label>
              <div className="participant-add-row">
                <input
                  value={newParticipantName}
                  onChange={(event) => setNewParticipantName(event.target.value)}
                  placeholder="이름 입력"
                  disabled={trip.participants.length >= 8}
                />
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={addParticipant}
                  disabled={!newParticipantName.trim() || trip.participants.length >= 8}
                >
                  추가
                </button>
              </div>
              <p className="panel-note">최대 8명까지 참여자를 등록할 수 있습니다.</p>
            </div>
            <div className="participant-list">
              {trip.participants.map((participant, index) => (
                <div key={participant.id} className="participant-row">
                  <input
                    className="participant-name-input"
                    value={participant.name}
                    onChange={(event) => updateParticipantName(participant.id, event.target.value)}
                  />
                  <button
                    type="button"
                    className="button button-remove"
                    onClick={() => removeParticipant(participant.id)}
                    disabled={trip.participants.length <= 1}
                  >
                    삭제
                  </button>
                </div>
              ))}
            </div>
            <button className="button button-primary" type="submit">기록 시작하기</button>
          </form>
        </section>
      ) : null}

      <section className="panel">
        <h2>여행 요약</h2>
        <div className="summary-grid">
          <div className="summary-card">
            <p className="summary-label">총 비용</p>
            <p className="summary-value">{balance.total.toLocaleString()}원</p>
          </div>
          <div className="summary-card">
            <p className="summary-label">공동 지출</p>
            <p className="summary-value">{balance.commonTotal.toLocaleString()}원</p>
          </div>
          <div className="summary-card">
            <p className="summary-label">1인 부담</p>
            <p className="summary-value">{sharePerPerson.toLocaleString()}원</p>
          </div>
          <div className="summary-card">
            <p className="summary-label">참여자 수</p>
            <p className="summary-value">{participants.length}명</p>
          </div>
        </div>
      </section>
      <section className="panel">
        <h2>참여자 정산</h2>
        <div className="participant-balance-grid">
          {participants.map((participant) => {
            const value = balance.settlement[participant.id] ?? 0;
            return (
              <div key={participant.id} className="participant-balance-card">
                <p className="summary-label">{participant.name}</p>
                <p className="balance-value {value >= 0 ? 'positive' : 'negative'}">
                  {value > 0 ? "+" : ""}{value.toLocaleString()}원
                </p>
                <p className="panel-note">{value === 0 ? "균형" : value > 0 ? "받을 금액" : "내야 할 금액"}</p>
              </div>
            );
          })}
        </div>
      </section>

      {activeTab === "log" ? (
        <section className="panel">
          <h2>기록하기</h2>
          <p className="panel-description">방문 장소와 지출 항목을 추가해서 여행 기록을 채워보세요.</p>
          <div className="form-grid">
            <form className="form-card" onSubmit={addPlace}>
              <h3>방문 장소 추가</h3>
              <div className="form-row">
                <label>이름</label>
                <input
                  value={placeForm.name}
                  onChange={(event) => setPlaceForm({ ...placeForm, name: event.target.value })}
                  placeholder="예: 명동"
                  required
                />
              </div>
              <div className="form-row">
                <label>현지어 이름</label>
                <input
                  value={placeForm.localName}
                  onChange={(event) => setPlaceForm({ ...placeForm, localName: event.target.value })}
                  placeholder="예: Myeongdong"
                />
              </div>
              <div className="form-row">
                <label>지도 링크</label>
                <input
                  value={placeForm.mapUrl}
                  onChange={(event) => setPlaceForm({ ...placeForm, mapUrl: event.target.value })}
                  placeholder="https://maps.google.com/..."
                />
              </div>
              <div className="form-row">
                <label>방문일</label>
                <input
                  type="date"
                  value={placeForm.visitDate}
                  onChange={(event) => setPlaceForm({ ...placeForm, visitDate: event.target.value })}
                  required
                />
              </div>
              <div className="form-row">
                <label>메모</label>
                <textarea
                  value={placeForm.note}
                  onChange={(event) => setPlaceForm({ ...placeForm, note: event.target.value })}
                  rows={3}
                  placeholder="간단한 메모를 작성하세요"
                />
              </div>
              <button className="button button-primary" type="submit">장소 추가</button>
            </form>

            <form className="form-card" onSubmit={addExpense}>
              <h3>지출 추가</h3>
              <div className="form-row">
                <label>카테고리</label>
                <select
                  value={expenseForm.category}
                  onChange={(event) => setExpenseForm({ ...expenseForm, category: event.target.value as ExpenseCategory })}
                >
                  {Object.entries(categoryLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>제목</label>
                <input
                  value={expenseForm.title}
                  onChange={(event) => setExpenseForm({ ...expenseForm, title: event.target.value })}
                  placeholder="예: 점심 식사"
                  required
                />
              </div>
              <div className="form-row">
                <label>금액</label>
                <input
                  type="number"
                  min="0"
                  value={expenseForm.amount}
                  onChange={(event) => setExpenseForm({ ...expenseForm, amount: event.target.value })}
                  placeholder="원"
                  required
                />
              </div>
              <div className="form-row">
                <label>결제자</label>
                <select
                  value={expenseForm.payer}
                  onChange={(event) => setExpenseForm({ ...expenseForm, payer: event.target.value })}
                >
                  {trip.participants.map((participant) => (
                    <option key={participant.id} value={participant.id}>{participant.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-row checkbox-row">
                <label>
                  <input
                    type="checkbox"
                    checked={expenseForm.splitCommon}
                    onChange={(event) => setExpenseForm({ ...expenseForm, splitCommon: event.target.checked })}
                  />
                  공동 지출
                </label>
              </div>
              <div className="form-row">
                <label>날짜</label>
                <input
                  type="date"
                  value={expenseForm.date}
                  onChange={(event) => setExpenseForm({ ...expenseForm, date: event.target.value })}
                  required
                />
              </div>
              <div className="form-row">
                <label>메모</label>
                <textarea
                  value={expenseForm.note}
                  onChange={(event) => setExpenseForm({ ...expenseForm, note: event.target.value })}
                  rows={3}
                  placeholder="지출 내역을 적어보세요"
                />
              </div>
              <button className="button button-primary" type="submit">지출 추가</button>
            </form>
          </div>
        </section>
      ) : null}

      <section className="panel">
        <h2>카테고리 비용</h2>
        <div className="category-grid">
          {Object.entries(categoryLabels).map(([category, label]) => (
            <div key={category} className="category-card">
              <p>{label}</p>
              <p>{(expenseByCategory[category as ExpenseCategory] || 0).toLocaleString()}원</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>방문 장소</h2>
        <ul className="detail-list">
          {trip.visitPlaces.length === 0 ? (
            <li className="empty-state">방문 장소를 추가해보세요.</li>
          ) : (
            trip.visitPlaces.map((place) => (
              <li key={place.id}>
                <strong>{place.name}</strong> {place.localName && <span>({place.localName})</span>}
                <p>{place.visitDate}</p>
                {place.mapUrl && (
                  <p><a href={place.mapUrl} target="_blank">지도 보기</a></p>
                )}
                {place.note && <p>{place.note}</p>}
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="panel">
        <h2>지출 내역</h2>
        <ul className="expense-list">
          {trip.expenses.length === 0 ? (
            <li className="empty-state">지출을 추가해보세요.</li>
          ) : (
            trip.expenses.map((expense) => (
              <li key={expense.id} className={expense.splitCommon ? "expense-common" : "expense-personal"}>
                <div>
                  <strong>{expense.title}</strong>
                  <p>{categoryLabels[expense.category]} · {getParticipantName(expense.payer)} · {expense.date}</p>
                </div>
                <div>
                  <p>{expense.amount.toLocaleString()}원</p>
                  <p>{expense.splitCommon ? "공동" : "개인"}</p>
                </div>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}

export default App;
