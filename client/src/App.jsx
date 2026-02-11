import { Routes, Route } from 'react-router-dom'
import GameSelect from './pages/GameSelect'
import Home from './pages/Home'
import Game from './pages/Game'
import Mobile from './pages/Mobile'
import TugHome from './pages/TugOfWar/TugHome'
import TugGame from './pages/TugOfWar/TugGame'
import TugMobile from './pages/TugOfWar/TugMobile'
import RaceHome from './pages/Racing/RaceHome'
import RaceGame from './pages/Racing/RaceGame'
import RaceMobile from './pages/Racing/RaceMobile'
import GoldMinerHome from './pages/GoldMiner/GoldMinerHome'
import GoldMinerGame from './pages/GoldMiner/GoldMinerGame'
import GoldMinerMobile from './pages/GoldMiner/GoldMinerMobile'
import TankBattleHome from './pages/TankBattle/TankBattleHome'
import TankBattleGame from './pages/TankBattle/TankBattleGame'
import TankBattleMobile from './pages/TankBattle/TankBattleMobile'

function App() {
  return (
    <Routes>
      {/* 游戏选择主页 */}
      <Route path="/" element={<GameSelect />} />
      
      {/* 鱿鱼游戏 - 一二三木头人 */}
      <Route path="/squid-game" element={<Home />} />
      <Route path="/squid-game/play" element={<Game />} />
      <Route path="/mobile" element={<Mobile />} />
      
      {/* 摇晃拔河 */}
      <Route path="/tug-of-war" element={<TugHome />} />
      <Route path="/tug-of-war/game" element={<TugGame />} />
      <Route path="/tug-of-war/mobile" element={<TugMobile />} />
      
      {/* 道具赛车 */}
      <Route path="/racing" element={<RaceHome />} />
      <Route path="/racing/game" element={<RaceGame />} />
      <Route path="/racing/mobile" element={<RaceMobile />} />
      
      {/* 黄金矿工 */}
      <Route path="/gold-miner" element={<GoldMinerHome />} />
      <Route path="/gold-miner/game" element={<GoldMinerGame />} />
      <Route path="/gold-miner/mobile" element={<GoldMinerMobile />} />
      
      {/* 坦克大战 */}
      <Route path="/tank-battle" element={<TankBattleHome />} />
      <Route path="/tank-battle/game" element={<TankBattleGame />} />
      <Route path="/tank-battle/mobile" element={<TankBattleMobile />} />
    </Routes>
  )
}

export default App
