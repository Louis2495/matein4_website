import Workshop from "./learn/Workshop";
import { ArrowLeft, Wrench } from "lucide-react";
import { useState } from "react";
import { validateFen } from "chess.js";
import { base } from "../lib/store";
import { useApp } from "../lib/context";
import { PageTitle, Button } from "../components/UI";
import OpeningTraps from "./learn/OpeningTraps";
import Openings from "./learn/Openings";
import Repertoire from "./learn/Repertoire";
import FamousGames from "./learn/FamousGames";
import Endgames from "./learn/Endgames";
import Encyclopedia from "./learn/Encyclopedia";
import Playground from "./learn/Playground";
import Knowledge from "./learn/Knowledge";
export default function Learn() {
  const { detail, navigate, library } = useApp();
  const section = detail.split(":")[0];
  const position = section === "position" ? detail.slice("position:".length) : "";
  const [openingTab,setOpeningTab]=useState("Lessons");
  const labels: Record<string,string>={workshop:"Workshop",repertoire:"Your repertoire",train:"Train an opening",lessons:"Opening lessons",traps:"Opening lessons",search:"Opening lessons",position:"Opening lessons",famous:"Famous Games",history:"History",endgames:"Endgame Lessons",encyclopedia:"Encyclopedia",trivia:"Trivia",facts:"Trivia",quizzes:"Famous Games"};
  const showTraps = section === "traps" || openingTab === "Traps";
  const openingTabs = <div className="segmented learn-section-tabs" role="group" aria-label="Opening lessons section">
    {["Lessons", "Traps"].map(tab => <button key={tab} aria-pressed={showTraps === (tab === "Traps")}
      className={showTraps === (tab === "Traps") ? "active" : ""} onClick={() => {
        setOpeningTab(tab);
        if (section === "traps" && tab === "Lessons") navigate("learn", "lessons");
      }}>{tab}</button>)}
  </div>;
  if (detail)
    return (
      <>
        {section !== "famous" && section !== "quizzes" && section !== "encyclopedia" && <div className="learn-page-heading">
          <Button
            className="learn-back"
            aria-label={section === "repertoire" && detail !== "repertoire" ? "Back to repertoire" : "Back to Learn"}
            onClick={() => navigate("learn", section === "repertoire" && detail !== "repertoire" ? "repertoire" : undefined)}
          >
            <ArrowLeft size={21} />
          </Button>
          <PageTitle title={labels[section] || "Learn"}></PageTitle>
        </div>}
        {section==="workshop" ? <Workshop/> : ["lessons","traps","search","position"].includes(section) ? (
          showTraps ? <OpeningTraps sectionTabs={openingTabs} /> :
            <Openings mode="lesson" sectionTabs={openingTabs} query={section==="search"?detail.slice(7):""}
              position={position && validateFen(position).ok ? position : undefined}
              selectedId={section==="lessons"?detail.slice(8):undefined} />
        ) : section==="famous" || section==="quizzes" ? <FamousGames/> : section==="history" ? <Knowledge section="history"/> : section==="encyclopedia" ? <Encyclopedia/> : section==="trivia" || section==="facts" ? <Playground/> : section==="repertoire" ? <Repertoire/> : section==="endgames" ? <Endgames/> : <Openings mode={section==="train"?"train":"lesson"}/>}

      </>
    );
  const tiles=[
    {id:"repertoire",title:"Your repertoire",text:`${library.repertoire.length} ${library.repertoire.length === 1 ? "variation" : "variations"}`,tile:0},
    {id:"lessons",title:"Opening lessons",text:"Lessons, traps & refutations",tile:1},
    {id:"endgames",title:"Endgame Lessons",text:"18 positions · engine replies",tile:2},
    {id:"train",title:"Train an opening",text:"Practice the next move",tile:3},
    {id:"history",title:"History",text:"Champions & milestones",tile:4},
    {id:"encyclopedia",title:"Encyclopedia",text:"Motifs, players, events & more",tile:5},
    {id:"famous",title:"Famous Games",text:"Replay legendary chess games",tile:6},
    {id:"trivia",title:"Trivia",text:"Test your chess knowledge",tile:7},
  ];
  return <div className="learn-landing"><h1>Learn</h1><div className="learn-groups">{[
    {title:"Lessons & practice",ids:["repertoire","lessons","endgames","train"]},
    {title:"Explore chess",ids:["history","encyclopedia","trivia","famous"]},
  ].map(group=><section className="learn-group" key={group.title}><div className="learn-group-heading"><h2 className="learn-group-title">{group.title}</h2>
    {group.ids.includes("repertoire") && <Button className="workshop-tab" onClick={()=>navigate("learn","workshop")}><Wrench size={16}/>Workshop</Button>}</div><div className="learn-hub">{group.ids.map(id=>tiles.find(t=>t.id===id)!).map(t=><button className="card learn-tile" key={t.id} onClick={()=>navigate("learn",t.id)}>{t.id==="famous" ? <img className="learn-picture famous-games-picture" src={`${base}learn/famous-games.webp`} alt=""/> : <span className="learn-picture" aria-hidden="true" style={{backgroundImage:`url("${base}learn/${t.tile===3?'illustrations.webp':'subjects.webp'}")`,backgroundSize:"400% 200%",backgroundPosition:`${(t.tile%4)*100/3}% ${Math.floor(t.tile/4)*100}%`}}/>}<h2>{t.title}</h2><p>{t.text}</p></button>)}</div></section>)}</div></div>;
}
