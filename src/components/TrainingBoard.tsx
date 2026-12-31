import { useEffect, useMemo, useState } from "react";
import { Board } from "./Board";
import { PieceStand } from "./PieceStand";
import { PromotionDialog } from "./PromotionDialog";
import { GameState, Move, PieceKind, Square, getPiece, legalDropsForPiece, legalMovesForSquare, pieceText } from "../domain/shogi";

export function TrainingBoard({ state, onMove, disabled = false, guideMove, focusSquares, animateMove, compact = false, flipped = false }: {
  state: GameState; onMove: (move:Move)=>void; disabled?:boolean; guideMove?:Move; focusSquares?:Square[]; animateMove?:boolean; compact?:boolean; flipped?:boolean;
}) {
  const [selected,setSelected]=useState<Square|null>(null);
  const [drop,setDrop]=useState<PieceKind|null>(null);
  const [promotion,setPromotion]=useState<Move[]>([]);
  useEffect(()=>{setSelected(null);setDrop(null);setPromotion([]);},[state.history.length,disabled]);
  const targets=useMemo(()=>disabled?[]:drop?legalDropsForPiece(state,drop):selected?legalMovesForSquare(state,selected):[],[state,selected,drop,disabled]);
  const commit=(m:Move)=>{setSelected(null);setDrop(null);setPromotion([]);onMove(m);};
  const choose=(s:Square)=>{
    if(disabled)return;
    const moves=targets.filter(m=>m.to.x===s.x&&m.to.y===s.y);
    if(moves.length===1){commit(moves[0]);return;}
    if(moves.length>1){setPromotion(moves);return;}
    setDrop(null);
    setSelected(getPiece(state.board,s)?.color===state.turn?s:null);
  };
  const selectDrop=(kind:PieceKind)=>{if(!disabled){setDrop(kind);setSelected(null);}};
  const topColor = flipped ? "black" : "white";
  const bottomColor = flipped ? "white" : "black";
  return <div className="trainingBoard">
    <PieceStand state={state} color={topColor} active={!disabled&&state.turn===topColor} compact={compact} selectedDrop={drop} onSelectDrop={selectDrop}/>
    <Board state={state} selectedSquare={selected} legalTargets={targets} lastMove={state.history[state.history.length-1]?.move} onSquareClick={choose} guideMove={guideMove} focusSquares={focusSquares} readOnly={disabled} animateMove={animateMove} flipped={flipped}/>
    <PieceStand state={state} color={bottomColor} active={!disabled&&state.turn===bottomColor} compact={compact} selectedDrop={drop} onSelectDrop={selectDrop}/>
    {promotion.length>0&&<PromotionDialog moves={promotion} turnLabel={state.turn} piece={selected&&getPiece(state.board,selected)?pieceText(getPiece(state.board,selected)!):"駒"} onChoose={commit} onCancel={()=>setPromotion([])}/>}
  </div>;
}
