import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Crown, Plus, Timer, Trash2, Ban, Sparkles, Trophy, RotateCcw, Users, Shuffle, ShieldAlert } from 'lucide-react';
import confetti from 'canvas-confetti';
import './styles.css';

const STORAGE_KEY = 'lunch-royale-game-v1';
const PLAYER_KEY = 'lunch-royale-player-v1';
const DEFAULT_MINUTES = 30;
const WILDCARDS = ['Tacos', 'Pizza', 'Mediterranean', 'Thai', 'Burgers', 'Sushi', 'BBQ', 'Sandwiches', 'Indian', 'Ramen', 'Salads', 'Wings'];

function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

function normalizeName(name) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function loadGame() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function loadPlayer() {
  const raw = localStorage.getItem(PLAYER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function newGame() {
  return {
    id: uid('game'),
    status: 'submitting',
    round: 1,
    votingMinutes: DEFAULT_MINUTES,
    roundEndsAt: null,
    options: [],
    players: [],
    votes: [],
    eliminatedLog: [],
    winnerId: null,
    wheelResult: null,
    createdAt: new Date().toISOString()
  };
}

function calculateScores(game, round = game.round) {
  const scores = {};
  game.options.filter(o => !o.eliminated).forEach(o => {
    scores[o.id] = o.hadRecently ? -1 : 0;
  });
  game.votes.filter(v => v.round === round).forEach(v => {
    if (scores[v.optionId] === undefined) return;
    scores[v.optionId] += v.type === 'veto' ? -2 : 1;
  });
  return scores;
}

function activeOptions(game) {
  return game.options.filter(o => !o.eliminated);
}

function App() {
  const [game, setGame] = useState(() => loadGame() || newGame());
  const [player, setPlayer] = useState(() => loadPlayer());
  const [name, setName] = useState('');
  const [optionName, setOptionName] = useState('');
  const [now, setNow] = useState(Date.now());
  const [wheelSpinning, setWheelSpinning] = useState(false);

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(game)), [game]);
  useEffect(() => { if (player) localStorage.setItem(PLAYER_KEY, JSON.stringify(player)); }, [player]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (game.status === 'voting' && game.roundEndsAt && now >= new Date(game.roundEndsAt).getTime()) {
      setGame(g => ({ ...g, status: 'results' }));
    }
  }, [now, game.status, game.roundEndsAt]);

  const currentPlayer = useMemo(() => {
    if (!player) return null;
    return game.players.find(p => p.id === player.id) || player;
  }, [game.players, player]);

  const scores = useMemo(() => calculateScores(game), [game]);
  const remaining = activeOptions(game);
  const votedThisRound = currentPlayer && game.votes.some(v => v.round === game.round && v.playerId === currentPlayer.id && v.type === 'vote');
  const vetoUsed = currentPlayer?.vetoUsed || false;
  const timeLeftMs = Math.max(0, game.roundEndsAt ? new Date(game.roundEndsAt).getTime() - now : 0);
  const timeLeft = formatDuration(timeLeftMs);

  function joinGame(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const p = { id: uid('player'), name: trimmed, vetoUsed: false };
    setPlayer(p);
    setGame(g => ({ ...g, players: [...g.players, p] }));
    setName('');
  }

  function addOption(e) {
    e.preventDefault();
    const trimmed = optionName.trim();
    if (!trimmed) return;
    setGame(g => {
      const exists = g.options.some(o => normalizeName(o.name) === normalizeName(trimmed));
      if (exists) return g;
      return { ...g, options: [...g.options, { id: uid('option'), name: trimmed, eliminated: false, hadRecently: false, isWildcard: false }] };
    });
    setOptionName('');
  }

  function addWildcard() {
    setGame(g => {
      const existing = new Set(g.options.map(o => normalizeName(o.name)));
      const possible = WILDCARDS.filter(w => !existing.has(normalizeName(w)));
      const pick = possible[Math.floor(Math.random() * possible.length)] || `Wildcard ${g.options.length + 1}`;
      return { ...g, options: [...g.options, { id: uid('option'), name: pick, eliminated: false, hadRecently: false, isWildcard: true }] };
    });
  }

  function toggleRecent(id) {
    setGame(g => ({ ...g, options: g.options.map(o => o.id === id ? { ...o, hadRecently: !o.hadRecently } : o) }));
  }

  function removeOption(id) {
    setGame(g => ({ ...g, options: g.options.filter(o => o.id !== id), votes: g.votes.filter(v => v.optionId !== id) }));
  }

  function startVoting() {
    if (remaining.length < 2) return;
    setGame(g => ({ ...g, status: 'voting', roundEndsAt: new Date(Date.now() + g.votingMinutes * 60 * 1000).toISOString(), wheelResult: null }));
  }

  function submitVote(optionId, type) {
    if (!currentPlayer || game.status !== 'voting') return;
    if (type === 'vote' && votedThisRound) return;
    if (type === 'veto' && vetoUsed) return;
    setGame(g => {
      const nextVotes = [...g.votes, { id: uid('vote'), round: g.round, playerId: currentPlayer.id, optionId, type }];
      const nextPlayers = type === 'veto' ? g.players.map(p => p.id === currentPlayer.id ? { ...p, vetoUsed: true } : p) : g.players;
      if (type === 'veto') setPlayer(p => ({ ...p, vetoUsed: true }));
      return { ...g, votes: nextVotes, players: nextPlayers };
    });
  }

  function endRoundNow() {
    setGame(g => ({ ...g, status: 'results' }));
  }

  function resolveRound() {
    const opts = activeOptions(game);
    if (opts.length <= 2) {
      const max = Math.max(...opts.map(o => scores[o.id] ?? 0));
      const winners = opts.filter(o => (scores[o.id] ?? 0) === max);
      if (winners.length > 1) return spinWheel(winners, 'winner');
      finishGame(winners[0].id);
      return;
    }
    const min = Math.min(...opts.map(o => scores[o.id] ?? 0));
    const losers = opts.filter(o => (scores[o.id] ?? 0) === min);
    if (losers.length > 1) return spinWheel(losers, 'eliminate');
    eliminateAndContinue(losers[0].id);
  }

  function spinWheel(options, mode) {
    setWheelSpinning(true);
    setGame(g => ({ ...g, status: 'wheel', wheelResult: { mode, options: options.map(o => o.id), selectedId: null } }));
    setTimeout(() => {
      const selected = options[Math.floor(Math.random() * options.length)];
      setGame(g => ({ ...g, wheelResult: { ...g.wheelResult, selectedId: selected.id } }));
      setWheelSpinning(false);
    }, 1800);
  }

  function applyWheelResult() {
    const result = game.wheelResult;
    if (!result?.selectedId) return;
    if (result.mode === 'winner') finishGame(result.selectedId);
    else eliminateAndContinue(result.selectedId);
  }

  function eliminateAndContinue(optionId) {
    setGame(g => ({
      ...g,
      status: 'submitting',
      round: g.round + 1,
      roundEndsAt: null,
      wheelResult: null,
      options: g.options.map(o => o.id === optionId ? { ...o, eliminated: true } : o),
      eliminatedLog: [...g.eliminatedLog, { round: g.round, optionId, name: g.options.find(o => o.id === optionId)?.name || 'Unknown' }]
    }));
  }

  function finishGame(winnerId) {
    setGame(g => ({ ...g, status: 'finished', winnerId, roundEndsAt: null }));
    setTimeout(() => confetti({ particleCount: 180, spread: 80, origin: { y: 0.6 } }), 150);
  }

  function resetAll() {
    const g = newGame();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(g));
    setGame(g);
  }

  if (!currentPlayer) {
    return <Shell game={game}><section className="hero"><div className="logo"><Crown/> Lunch Royale</div><h1>One office. One lunch. No mercy.</h1><p>Join the office lunch vote, submit options, vote anonymously, and help crown today’s winner.</p><form onSubmit={joinGame} className="join-card"><input value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name"/><button>Join Game</button></form></section></Shell>;
  }

  return <Shell game={game} player={currentPlayer} resetAll={resetAll}>
    <div className="grid">
      <main className="panel main-panel">
        {game.status === 'submitting' && <Submitting game={game} optionName={optionName} setOptionName={setOptionName} addOption={addOption} addWildcard={addWildcard} toggleRecent={toggleRecent} removeOption={removeOption} startVoting={startVoting} remaining={remaining}/>} 
        {game.status === 'voting' && <Voting game={game} remaining={remaining} scores={scores} timeLeft={timeLeft} votedThisRound={votedThisRound} vetoUsed={vetoUsed} submitVote={submitVote} endRoundNow={endRoundNow}/>} 
        {game.status === 'results' && <Results game={game} remaining={remaining} scores={scores} resolveRound={resolveRound}/>} 
        {game.status === 'wheel' && <Wheel game={game} wheelSpinning={wheelSpinning} applyWheelResult={applyWheelResult}/>} 
        {game.status === 'finished' && <Winner game={game} resetAll={resetAll}/>} 
      </main>
      <Sidebar game={game} scores={scores} currentPlayer={currentPlayer}/>
    </div>
  </Shell>;
}

function Shell({ children, game, player, resetAll }) {
  return <div className="app"><header><div className="brand"><Crown/><span>Lunch Royale</span></div><div className="header-actions">{player && <span className="pill"><Users size={16}/> {player.name}</span>}{resetAll && <button className="ghost" onClick={resetAll}><RotateCcw size={16}/> New Game</button>}</div></header>{children}</div>;
}

function Submitting({ game, optionName, setOptionName, addOption, addWildcard, toggleRecent, removeOption, startVoting, remaining }) {
  return <><div className="section-title"><h2>Build the lunch bracket</h2><p>Add options, mark anything recently eaten, then start the next 30-minute vote.</p></div><form onSubmit={addOption} className="add-row"><input value={optionName} onChange={e => setOptionName(e.target.value)} placeholder="Add restaurant or food idea"/><button><Plus size={18}/> Add</button><button type="button" className="secondary" onClick={addWildcard}><Shuffle size={18}/> Wildcard</button></form><OptionList options={remaining} scores={{}} showActions toggleRecent={toggleRecent} removeOption={removeOption}/><div className="footer-actions"><button disabled={remaining.length < 2} onClick={startVoting}><Timer size={18}/> Start {game.votingMinutes}-Minute Vote</button></div></>;
}
function Voting({ game, remaining, timeLeft, votedThisRound, vetoUsed, submitVote, endRoundNow }) {
  return <><div className="section-title"><h2>Round {game.round} voting</h2><p>Voting is anonymous. Everyone gets one vote per round and one veto for the whole game.</p></div><div className="timer-card"><Timer/><strong>{timeLeft}</strong><span>remaining</span></div><div className="cards">{remaining.map(o => <div className="option-card" key={o.id}><div><h3>{o.name}</h3><p>{o.hadRecently ? 'Recently had penalty: -1' : o.isWildcard ? 'Random wildcard' : 'Lunch option'}</p></div><div className="vote-buttons"><button disabled={votedThisRound} onClick={() => submitVote(o.id, 'vote')}>Vote</button><button className="danger" disabled={vetoUsed} onClick={() => submitVote(o.id, 'veto')}><Ban size={16}/> Veto</button></div></div>)}</div><div className="footer-actions"><button className="secondary" onClick={endRoundNow}>End Round Now</button></div></>;
}
function Results({ game, remaining, scores, resolveRound }) {
  return <><div className="section-title"><h2>Round {game.round} results</h2><p>Scores include votes, vetoes, and recently-had penalties.</p></div><OptionList options={[...remaining].sort((a,b)=>(scores[b.id]??0)-(scores[a.id]??0))} scores={scores}/><div className="footer-actions"><button onClick={resolveRound}><Trash2 size={18}/> Resolve Round</button></div></>;
}
function Wheel({ game, wheelSpinning, applyWheelResult }) {
  const tied = game.options.filter(o => game.wheelResult?.options.includes(o.id));
  const selected = game.options.find(o => o.id === game.wheelResult?.selectedId);
  return <><div className="section-title"><h2>Tie-breaker spin wheel</h2><p>{game.wheelResult?.mode === 'winner' ? 'The wheel will pick the winner.' : 'The wheel will pick who gets eliminated.'}</p></div><div className={`wheel ${wheelSpinning ? 'spin' : ''}`}>{selected ? selected.name : tied.map(o => o.name).join(' • ')}</div><div className="footer-actions"><button disabled={!selected} onClick={applyWheelResult}><Sparkles size={18}/> Apply Result</button></div></>;
}
function Winner({ game, resetAll }) {
  const winner = game.options.find(o => o.id === game.winnerId);
  return <section className="winner"><Trophy size={72}/><h1>{winner?.name || 'Winner'}</h1><p>Today’s office lunch has been crowned.</p><button onClick={resetAll}><RotateCcw size={18}/> Start New Game</button></section>;
}
function OptionList({ options, scores, showActions, toggleRecent, removeOption }) {
  if (!options.length) return <div className="empty">No lunch options yet.</div>;
  return <div className="list">{options.map(o => <div className="list-row" key={o.id}><div><strong>{o.name}</strong><span>{o.isWildcard ? 'Wildcard' : 'Submitted'} {o.hadRecently ? ' • Recently had: -1' : ''}</span></div>{showActions ? <div className="row-actions"><button className="mini" onClick={() => toggleRecent(o.id)}><ShieldAlert size={15}/> Recent</button><button className="mini danger" onClick={() => removeOption(o.id)}><Trash2 size={15}/></button></div> : <b>{scores[o.id] ?? 0}</b>}</div>)}</div>;
}
function Sidebar({ game, scores, currentPlayer }) {
  return <aside className="panel sidebar"><h3>Game status</h3><div className="stat"><span>Status</span><b>{game.status}</b></div><div className="stat"><span>Round</span><b>{game.round}</b></div><div className="stat"><span>Players</span><b>{game.players.length}</b></div><div className="stat"><span>Veto</span><b>{currentPlayer.vetoUsed ? 'Used' : 'Available'}</b></div><h3>Eliminated</h3>{game.eliminatedLog.length ? game.eliminatedLog.map(e => <div className="small-log" key={`${e.round}-${e.optionId}`}>Round {e.round}: {e.name}</div>) : <p className="muted">Nobody yet.</p>}<h3>Current scores</h3>{activeOptions(game).map(o => <div className="stat" key={o.id}><span>{o.name}</span><b>{scores[o.id] ?? 0}</b></div>)}</aside>;
}
function formatDuration(ms) { const s = Math.ceil(ms / 1000); const m = Math.floor(s / 60); const r = s % 60; return `${m}:${String(r).padStart(2, '0')}`; }

createRoot(document.getElementById('root')).render(<App />);
